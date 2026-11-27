import { needsSeriesRatingScore, ratingDraftKey } from './ratingDrafts';

export const RATING_SAVE_DELAY = 300;

// Vive con RatingProvider, no con el ciclo de vida de un editor ni de un arrastre.
export function createRatingAutosave({ service, onFailure = () => {}, delay = RATING_SAVE_DELAY }) {
  const jobs = new Map();
  let started = true;
  const keyFor = identity => ratingDraftKey(identity.animeId, identity.kind, identity.target, identity.scope);
  const clear = job => { clearTimeout(job.timer); job.timer = null; };
  const ensure = identity => {
    const key = keyFor(identity);
    if (!jobs.has(key)) jobs.set(key, { key, ...identity, candidate: null, blocked: false, active: new Set(), due: 0, timer: null, running: null, reported: '', retryRequested: false });
    return jobs.get(key);
  };
  const eligible = record => record && !record.recovered && !record.incomplete && !needsSeriesRatingScore(record);
  const report = job => {
    const record = service.get(job.key);
    if (!['failed', 'conflict'].includes(record?.status)) return;
    const token = `${record.generation}:${record.message}`;
    if (job.reported !== token) { job.reported = token; onFailure(job.key, record.message); }
  };
  const arm = job => {
    clear(job);
    const state = service.getSnapshot(), latest = service.get(job.key);
    const record = latest?.generation === job.candidate?.generation ? latest : job.candidate;
    const failed = record?.status === 'failed' && !job.retryRequested;
    if (!started || state.closing || state.resetting || job.active.size || job.blocked || job.running || !eligible(record) || failed || ['conflict', 'discarding'].includes(record.status) || !service.hasAnime(job.animeId)) return;
    job.timer = setTimeout(() => { job.timer = null; void run(job); }, Math.max(0, job.due - Date.now()));
  };
  const run = (job, force = false) => {
    clear(job);
    if (job.running) return job.running;
    const latestRecord = service.get(job.key), state = service.getSnapshot();
    const record = latestRecord?.generation === job.candidate?.generation ? latestRecord : job.candidate;
    if (!record) return Promise.resolve(true);
    if (!eligible(record)) return Promise.resolve(false);
    if (job.blocked || job.active.size || record.status === 'conflict' || record.status === 'discarding' || state.resetting || (!force && (state.closing || !started || record.status === 'failed' && !job.retryRequested))) return Promise.resolve(false);
    if (!force && job.due > Date.now()) { arm(job); return Promise.resolve(false); }
    const generation = record.generation;
    job.retryRequested = false;
    job.running = (async () => {
      try { await service.saveSnapshot(record); return service.wasCommitted(job.key, generation); }
      finally {
        job.running = null;
        const committed = service.wasCommitted(job.key, generation);
        if (committed && job.candidate?.generation === generation) job.candidate = null;
        if (!committed) { job.retryRequested = false; if (job.candidate?.generation === generation) job.candidate = { ...job.candidate, status: 'failed' }; }
        report(job);
        const latest = service.get(job.key);
        if ((!job.candidate || !latest) && !job.active.size) jobs.delete(job.key);
        else if (job.candidate?.generation !== generation) arm(job);
      }
    })();
    return job.running;
  };
  const unsubscribe = service.subscribe(() => {
    for (const job of jobs.values()) {
      if (!service.get(job.key) && !service.getSession(job.key).operation && !job.running && !job.active.size) {
        clear(job); jobs.delete(job.key);
      } else arm(job);
    }
  });
  return {
    owns: key => jobs.has(key) && service.get(key)?.savePolicy !== 'manual',
    isWriting: key => Boolean(jobs.get(key)?.running),
    update: (identity, patch) => {
      const job = ensure(identity);
      clear(job);
      job.due = Date.now() + delay;
      const result = service.stage(identity.animeId, identity.kind, identity.target, patch, undefined, { scope: identity.scope, savePolicy: 'automatic', incomplete: job.blocked });
      job.candidate = service.get(job.key);
      arm(job);
      return result;
    },
    begin: (identity, source = 'pointer') => { const job = ensure(identity); job.active.add(source); clear(job); },
    end: (identity, source = 'pointer') => {
      const job = jobs.get(keyFor(identity));
      if (!job) return;
      job.active.delete(source); job.due = Date.now() + delay;
      if (!service.get(job.key) && !job.running && !job.active.size) jobs.delete(job.key);
      else arm(job);
    },
    resume: identity => { const job = ensure(identity); service.resume(job.key); job.candidate = service.get(job.key); job.due = Date.now() + delay; arm(job); },
    retry: identity => { const job = ensure(identity); job.candidate = service.get(job.key); job.retryRequested = true; return run(job, true); },
    block: (identity, blocked) => { const job = ensure(identity); job.blocked = blocked; if (blocked) clear(job); else {
      const record = service.get(job.key);
      if (record?.savePolicy === 'automatic' && record.incomplete) { service.stage(identity.animeId, identity.kind, identity.target, {}, undefined, { scope: identity.scope, savePolicy: 'automatic', incomplete: false }); job.candidate = service.get(job.key); }
      job.due = Date.now() + delay; arm(job);
    } },
    flush: async keys => {
      const selected = [...jobs.values()].filter(job => !keys || keys.includes(job.key));
      let saved = true;
      for (const job of selected) {
        clear(job); job.active.clear(); job.due = 0;
        if (job.blocked) continue;
        if (job.running) await job.running;
        let record = job.candidate;
        // Una primera selección manual inconclusa es una intención recuperable, no un error.
        if (record && !record.recovered && !record.incomplete && !needsSeriesRatingScore(record)) {
          await run(job, true);
          record = job.candidate;
          if (record && !service.wasCommitted(job.key, record.generation)) saved = false;
        }
      }
      return saved;
    },
    start: () => { started = true; for (const job of jobs.values()) arm(job); },
    pause: () => { started = false; for (const job of jobs.values()) clear(job); },
    dispose: () => { started = false; for (const job of jobs.values()) clear(job); unsubscribe(); jobs.clear(); }
  };
}
