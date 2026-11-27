import { createRatingAutosave, RATING_SAVE_DELAY } from './ratingAutosave';
export const SERIES_SCORE_SAVE_DELAY = RATING_SAVE_DELAY;
export function createSeriesScoreAutosave(options) {
  const core = options.coordinator || createRatingAutosave(options);
  const identity = animeId => ({ animeId, kind: 'series', target: 'score' });
  return { ...core,
    update: (animeId, patch) => core.update(identity(animeId), patch),
    begin: (animeId, source) => core.begin(identity(animeId), source),
    end: (animeId, source) => core.end(identity(animeId), source),
    resume: animeId => core.resume(identity(animeId)),
    retry: animeId => core.retry(identity(animeId))
  };
}
