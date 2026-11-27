import { useCallback, useEffect, useSyncExternalStore } from 'react';
import i18n from '../i18n';
import { useOptionalRatings } from '../context/RatingContext';
import { hasRatingDraftChanges, ratingDraftKey } from '../services/ratingDrafts';
import { useOptionalEditGuard } from '../components/core/SettingsExitGuard';
const noopSubscribe = () => () => {};
const emptySession = { record: null, operation: null, resolution: null };
const emptySnapshot = () => emptySession;
export function useRatingDraft(animeId, kind, target, canonical, scope, active = true) {
  const ratings = useOptionalRatings();
  const guard = useOptionalEditGuard();
  const service = ratings?.draftService;
  const key = ratingDraftKey(animeId, kind, target, scope);
  const subscribe = useCallback(listener => service ? service.subscribeKey(key, listener) : noopSubscribe(), [service, key]);
  const snapshot = useCallback(() => service?.getSession(key) ?? emptySession, [service, key]);
  const { record, operation, resolution } = useSyncExternalStore(subscribe, snapshot, emptySnapshot);
  const busy = Boolean(operation) || ['saving', 'discarding'].includes(record?.status);
  const availability = useCallback(() => {
    const state = service?.getSnapshot();
    return JSON.stringify([state?.ready ?? false, state?.error || '', state?.persistenceError || '', state?.resetting ?? false, state?.closing ?? false]);
  }, [service]);
  const meta = JSON.parse(useSyncExternalStore(service?.subscribe || noopSubscribe, availability, availability));
  useEffect(() => active ? service?.mount(key) : undefined, [service, key, active]);
  const available = Boolean(animeId && (ratings?.hasAnime ? ratings.hasAnime(animeId) : service?.hasAnime(animeId)));
  const storeReady = ratings?.storeReady !== false;
  return {
    key,
    record,
    service,
    ready: meta[0] && storeReady && (!guard || guard.ready),
    error: meta[1] || guard?.error || (ratings?.storeError ? i18n.t('pages.errors.ratingsLoadError') : ''),
    persistenceError: meta[2],
    value: record?.recovered ? canonical : record?.snapshot ?? operation?.value ?? canonical,
    operation,
    busy,
    resetting: meta[3],
    closing: meta[4],
    discarding: operation?.type === 'discarding' || record?.status === 'discarding',
    saved: service?.wasSaved(key) ?? false,
    resolution,
    hasRatingChanges: hasRatingDraftChanges(record ?? operation?.draft),
    available,
    unavailable: meta[0] && !available ? i18n.t('pages.errors.seriesUnavailableDraft') : '',
    editable: active && available && storeReady && meta[0] && (!guard || guard.ready) && !record?.recovered && !busy && !meta[3] && !meta[4],
    retry: () => guard?.error ? guard.retry() : ratings?.storeError ? ratings.retryRatings?.() : service?.load(),
    update: patch => service?.stage(animeId, kind, target, patch, undefined, { scope, ...(scope ? { savePolicy: 'manual' } : {}) }),
    save: () => service?.save(key) ?? Promise.resolve(false),
    discard: () => service?.discard(key) ?? Promise.resolve(true),
    resume: () => service?.resume(key),
    reviewConflict: () => service?.reviewConflict(key)
  };
}
