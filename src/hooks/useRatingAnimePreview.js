import { useMemo, useSyncExternalStore } from 'react';
import { useOptionalRatings } from '../context/RatingContext';
const empty = {};
const noop = () => () => {};
const snapshot = () => empty;
export function useRatingAnimePreview(anime) {
  const service = useOptionalRatings()?.draftService;
  const state = useSyncExternalStore(service?.subscribe || noop, service?.getSnapshot || snapshot, snapshot);
  return useMemo(() => {
    if (!service || !anime) return anime;
    let next = anime;
    for (const record of service.previewRecords(anime.malId ?? anime.mal_id)) {
      if (record.kind === 'episode' && record.scope === 'rating') next = {
        ...next,
        episodeRatings: {
          ...next.episodeRatings,
          [record.target]: {
            ...next.episodeRatings?.[record.target],
            ...record.snapshot
          }
        }
      };
      if (record.kind === 'series' && record.target === 'score') next = {
        ...next,
        userScoreMode: record.snapshot.mode,
        userScore: record.snapshot.score
      };
    }
    return next;
    // La instantánea del servicio invalida esta superposición cuando cambia la generación del borrador.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anime, service, state]);
}
