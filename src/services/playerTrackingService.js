import { Channel, invoke } from '@tauri-apps/api/core';

// La propiedad del transporte permanece en Rust; este puente ordena la entrega
// y ancla las muestras nativas al reloj monótono del frontend (sus épocas difieren).
export function startPlayerTracking({ trackingId, candidatePaths, port }, onObservation, onError = () => {}) {
  let stopped = false;
  let lastSequence = -1;
  let lastRevision = -1;
  let clockOffset = Infinity;
  let refreshPromise = null;
  let options = { candidatePaths, port };
  let updateQueue = Promise.resolve();
  const channel = new Channel();
  const deliver = (raw, snapshot = false) => {
    if (stopped || !raw || raw.trackingId !== trackingId ||
        !Number.isSafeInteger(raw.sequence) || !Number.isSafeInteger(raw.revision) ||
        raw.revision < lastRevision || raw.sequence < lastSequence ||
        (!snapshot && raw.sequence === lastSequence)) return null;
    const receivedAtMonotonic = performance.now();
    const age = Number.isFinite(raw.sampleAgeMs) && raw.sampleAgeMs >= 0 ? raw.sampleAgeMs : Infinity;
    if (!Number.isFinite(raw.observedAtMs) || !Number.isFinite(age)) return null;
    clockOffset = Math.min(clockOffset, receivedAtMonotonic - raw.observedAtMs - age);
    const sampleAgeMs = Math.max(age, receivedAtMonotonic - raw.observedAtMs - clockOffset, 0);
    const observation = {
      ...raw,
      sampleAgeMs,
      receivedAtMonotonic,
      observedAtMonotonic: receivedAtMonotonic - sampleAgeMs,
      updatedAt: Date.now() - sampleAgeMs,
      snapshot,
    };
    lastSequence = raw.sequence;
    lastRevision = raw.revision;
    onObservation(observation);
    return observation;
  };
  channel.onmessage = (raw) => deliver(raw);
  const ready = invoke('start_player_tracking', { trackingId, candidatePaths, port, onObservation: channel });
  // Propaga fallos de registro incluso si quien llama solo conserva el controlador.
  ready.catch((error) => { if (!stopped) onError(error); });
  const controller = {
    ready,
    update(next) {
      if (stopped || JSON.stringify(next) === JSON.stringify(options)) return updateQueue;
      options = next;
      updateQueue = updateQueue.catch(() => {}).then(async () => {
        await ready;
        if (!stopped) await invoke('update_player_tracking', { trackingId, ...next });
      });
      updateQueue.catch((error) => { if (!stopped) onError(error); });
      return updateQueue;
    },
    refresh() {
      if (stopped) return Promise.resolve(null);
      if (!refreshPromise) {
        refreshPromise = ready.then(async () => {
          if (stopped) return null;
          return deliver(await invoke('get_player_tracking_snapshot', { trackingId }), true);
        }).finally(() => { refreshPromise = null; });
      }
      return refreshPromise;
    },
    async stop() {
      if (stopped) return;
      stopped = true; // Bloquea callbacks antes de esperar la cancelación nativa.
      channel.onmessage = () => {};
      await ready.catch(() => {});
      await stopPlayerTracking(trackingId);
    },
  };
  return controller;
}

export function stopPlayerTracking(trackingId) {
  if (!trackingId) return Promise.resolve();
  return invoke('stop_player_tracking', { trackingId });
}

export function replaceMpvFile(trackingId, mediaPath) {
  return invoke('replace_mpv_file', { trackingId, mediaPath });
}
