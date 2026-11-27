import { useOptionalRatings } from '../context/RatingContext';
import { needsSeriesRatingScore, ratingDraftValue } from '../services/ratingDrafts';
import { useRatingDraft } from './useRatingDraft';

export function useSeriesScore(animeId, anime, active = true) {
  const session = useRatingDraft(animeId, 'series', 'score', ratingDraftValue(anime, 'series', 'score'), undefined, active);
  const autosave = useOptionalRatings()?.seriesAutosave;
  return {
    ...session,
    // El autoguardado nunca bloquea una selección posterior ni interrumpe un arrastre activo.
    editable: active && session.available && session.ready && !session.record?.recovered && !session.discarding && !session.resetting && !session.closing,
    update: patch => autosave?.update(animeId, patch),
    onInteractionStart: source => autosave?.begin(animeId, source),
    onInteractionEnd: source => autosave?.end(animeId, source),
    resume: () => autosave?.resume(animeId),
    save: () => session.persistenceError && (!session.record || needsSeriesRatingScore(session.record))
      ? session.service.flush().then(() => true).catch(() => false)
      : autosave?.retry(animeId) ?? Promise.resolve(false),
    reviewConflict: () => { session.reviewConflict(); void autosave?.retry(animeId); }
  };
}

export { useRatingAnimePreview as useSeriesScorePreview } from './useRatingAnimePreview';
