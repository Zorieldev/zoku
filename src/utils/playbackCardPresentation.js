import i18n from '../i18n';

export const TELEMETRY_MAX_AGE_MS = 10000;
export const ESTIMATED_CLOCK_LIMIT_MS = 4000;

function formatPlaybackTime(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = String(seconds % 60).padStart(2, '0');
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${remainder}`
    : `${String(minutes).padStart(2, '0')}:${remainder}`;
}

function getEstimatedPresentation(episode, now) {
  const estimate = episode?.estimatedWatch;
  if (episode?.isLocal || !estimate || !Number.isFinite(estimate.elapsedMs) || estimate.elapsedMs < 0 ||
      !Number.isFinite(estimate.targetMs) || estimate.targetMs <= 0 ||
      !Number.isFinite(estimate.receivedAtMonotonic) ||
      !Number.isFinite(estimate.sampleAgeMs) || estimate.sampleAgeMs < 0) return null;
  const age = estimate.sampleAgeMs + now - estimate.receivedAtMonotonic;
  if (age < 0) return null;
  // Esta proyección es solo visual; el progreso persistido proviene exclusivamente
  // de observaciones nativas consecutivas confirmadas.
  const projected = estimate.canAdvance ? Math.min(age, ESTIMATED_CLOCK_LIMIT_MS) : 0;
  const elapsed = Math.min(estimate.targetMs, estimate.elapsedMs + projected);
  const remaining = Math.max(0, estimate.targetMs - elapsed);
  const time = i18n.t('pages.playback.remaining', { time: formatPlaybackTime(Math.ceil(remaining / 1000) * 1000) });
  return {
    mode: 'estimated', state: 'estimated', label: i18n.t('pages.playback.estimatedLabel'), time,
    percent: elapsed / estimate.targetMs * 100, valid: true,
    tick: Boolean(estimate.canAdvance) && age < ESTIMATED_CLOCK_LIMIT_MS && remaining > 0,
    expiresAt: null,
    progressLabel: i18n.t('pages.playback.estimatedProgressLabel'),
    progressValueText: i18n.t('pages.playback.estimatedProgressText', { time }),
    description: i18n.t('pages.playback.estimatedDesc'),
  };
}

export function getPlaybackCardPresentation(episode, now = performance.now()) {
  const sample = episode?.liveTelemetry;
  // Las instantáneas sin ancla siguen renderizándose; toda entrega nativa usa anclas monótonas.
  const age = Number.isFinite(sample?.receivedAtMonotonic)
    ? (sample.sampleAgeMs || 0) + (now - sample.receivedAtMonotonic)
    : Date.now() - sample?.updatedAt;
  const state = String(sample?.state || '').toLowerCase();
  const connected = sample?.connectionStatus === 'connected';
  const pausedAndConnected = connected && state === 'paused';
  const valid = !episode?.isLocal && !sample?.awaitingSnapshot && Boolean(sample?.isLive) &&
    (!sample.connectionStatus || connected) &&
    Number.isFinite(sample.positionMs) && Number.isFinite(sample.durationMs) && sample.durationMs > 0 &&
    Number.isFinite(age) && age >= 0 && (pausedAndConnected || age <= TELEMETRY_MAX_AGE_MS);
  if (!valid) {
    const estimated = getEstimatedPresentation(episode, now);
    if (estimated && !sample?.isLive) return estimated;
    return {
      state: !episode?.isLocal && episode?.status === 'detecting' ? 'detecting' : 'unavailable',
      label: !episode?.isLocal && episode?.status === 'detecting' ? i18n.t('pages.playback.detecting') : i18n.t('pages.playback.noTelemetryUpper'),
      mode: 'unavailable', time: '--:-- / --:--', percent: 0, valid: false, tick: false, expiresAt: null,
    };
  }
  const rate = Number.isFinite(sample.playbackRate) && sample.playbackRate > 0 ? sample.playbackRate : null;
  const limit = sample.maxExtrapolationMs ?? (sample.player === 'mpc' ? 1500 : 2500);
  const elapsed = state === 'playing' && rate !== null ? Math.min(age, limit) * rate : 0;
  const position = Math.min(sample.durationMs, Math.max(0, sample.positionMs) + elapsed);
  const labels = {
    playing: i18n.t('pages.playback.states.playing'),
    paused: i18n.t('pages.playback.states.paused'),
    stopped: i18n.t('pages.playback.states.stopped'),
    loading: i18n.t('pages.playback.states.loading'),
    ended: i18n.t('pages.playback.states.ended'),
  };
  return {
    mode: 'telemetry', tick: state === 'playing' && rate !== null && age < limit && position < sample.durationMs,
    expiresAt: pausedAndConnected ? null : Number.isFinite(sample.receivedAtMonotonic)
      ? sample.receivedAtMonotonic + TELEMETRY_MAX_AGE_MS - (sample.sampleAgeMs || 0) + 1
      : now + TELEMETRY_MAX_AGE_MS - age + 1,
    state: labels[state] ? state : 'unknown', label: labels[state] || i18n.t('pages.playback.noStateUpper'),
    time: `${formatPlaybackTime(position)} / ${formatPlaybackTime(sample.durationMs)}`,
    percent: position / sample.durationMs * 100, valid: true,
  };
}
