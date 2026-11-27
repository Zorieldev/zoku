import {
  createContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
  useContext,
} from 'react';
import { StoreContext } from './StoreContext';
import {
  getPrincipalFansub,
  getPreferredResolution,
  getRequiredTorrentFeeds,
  getEffectiveTorrentSourceFansub,
} from '../utils/torrentConfig';
import { TORRENT_REFRESH_INTERVAL_MS } from '../constants';
import { fetchNyaaFeed, clearNyaaCache } from '../services/nyaa';
import {
  mergeFeedItems,
  MAX_FEED_ITEMS,
  DEFAULT_FEED_EXPIRATION_MS,
  buildCompletedAnimeProfiles,
  pruneFeedItems,
} from '../utils/torrentFeedMerge';

const CACHE_DURATION = TORRENT_REFRESH_INTERVAL_MS;
const TORRENT_CACHE_STORAGE_KEY = 'zoku:torrent_feeds_cache:v1';

function loadPersistedFeeds() {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(TORRENT_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      // Sanear la forma: una entrada corrupta (items no-array) rompe a todos los
      // consumidores que hacen .filter/.map sobre getItemsForAnime.
      const sanitized = {};
      Object.entries(parsed).forEach(([key, feed]) => {
        if (feed && typeof feed === 'object' && Array.isArray(feed.items)) {
          sanitized[key] = feed;
        }
      });
      return sanitized;
    }
  } catch (e) {
    console.warn('[TorrentContext] Error loading cached torrent feeds:', e);
  }
  return {};
}

function savePersistedFeeds(feedsByKey) {
  try {
    if (typeof localStorage === 'undefined') return;
    const toSave = {};
    Object.entries(feedsByKey || {}).forEach(([key, feed]) => {
      toSave[key] = {
        key: feed.key,
        fansub: feed.fansub,
        lastFetch: feed.lastFetch,
        items: (feed.items || []).slice(0, MAX_FEED_ITEMS),
      };
    });
    localStorage.setItem(TORRENT_CACHE_STORAGE_KEY, JSON.stringify(toSave));
  } catch (e) {
    console.warn('[TorrentContext] Error saving cached torrent feeds:', e);
  }
}

export const TorrentContext = createContext(null);

export function TorrentProvider({ children }) {
  const { data: storeData, loading: storeLoading } = useContext(StoreContext);
  const principalFansub = useMemo(
    () => getPrincipalFansub(storeData.settings),
    [storeData.settings],
  );
  const preferredRes = useMemo(
    () => getPreferredResolution(storeData.settings),
    [storeData.settings],
  );
  // Clave estable: recalcular solo cuando cambian campos que alteran la lista de feeds requerida.
  const feedRelevantKey = useMemo(() => {
    return Object.entries(storeData.myAnimes || {})
      .map(([id, anime]) =>
        [
          id,
          anime?.torrentSourceFansub || '',
          (anime?.userStatus || '').toUpperCase(),
          (anime?.status || '').toUpperCase(),
          anime?.episodeAirDates ? Object.keys(anime.episodeAirDates).length : 0,
        ].join(':'),
      )
      .sort()
      .join(',');
  }, [storeData.myAnimes]);

  const requiredFeeds = useMemo(
    () =>
      getRequiredTorrentFeeds(
        storeData.myAnimes,
        storeData.settings,
        principalFansub,
        preferredRes,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [feedRelevantKey, storeData.settings, principalFansub, preferredRes],
  );

  const [feedsByKey, setFeedsByKey] = useState(() => loadPersistedFeeds());
  const [data, setData] = useState(() => {
    const initial = loadPersistedFeeds();
    return Object.values(initial).flatMap((feed) => feed.items || []);
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastFetch, setLastFetch] = useState(() => {
    const initial = loadPersistedFeeds();
    const timestamps = Object.values(initial)
      .map((f) => f.lastFetch || f.timestamp)
      .filter(Boolean);
    return timestamps.length > 0 ? Math.max(...timestamps) : null;
  });

  const timerRef = useRef(null);
  const requestIdRef = useRef(0);
  const feedsRef = useRef(feedsByKey);
  const consecutiveErrorsRef = useRef(0);

  const resetFeedState = useCallback((invalidateInFlight = false) => {
    if (invalidateInFlight) {
      requestIdRef.current += 1;
    }

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    feedsRef.current = {};
    setFeedsByKey({});
    setData([]);
    setError(null);
    setLastFetch(null);
    setIsLoading(false);
    savePersistedFeeds({});
  }, []);

  useEffect(() => {
    feedsRef.current = feedsByKey;
  }, [feedsByKey]);

  const runFeedCycle = useCallback(
    async (force = false) => {
      if (storeLoading) return;

      if (requiredFeeds.length === 0) {
        resetFeedState(true);
        return;
      }

      const requestId = ++requestIdRef.current;
      setIsLoading(true);
      setError(null);

      // Preservar feeds requeridos o recientes, purgando feeds huérfanos/ingeridos
      // que superen 30 días o queden vacíos tras podar animes completados/abandonados.
      const FEED_EXPIRATION_MS = DEFAULT_FEED_EXPIRATION_MS;
      const requiredKeySet = new Set(requiredFeeds.map((f) => f.key));
      const nextFeeds = {};
      const now = Date.now();
      const completedAnimeProfiles = buildCompletedAnimeProfiles(storeData.myAnimes);

      Object.entries(feedsRef.current || {}).forEach(([key, feed]) => {
        const isRequired = requiredKeySet.has(key);
        const lastFetchNum = Number(feed.lastFetch);
        const isRecent = !Number.isFinite(lastFetchNum) || lastFetchNum <= 0 || now - lastFetchNum < FEED_EXPIRATION_MS;
        const hasItems = Array.isArray(feed.items) && feed.items.length > 0;

        if (isRequired || (isRecent && hasItems)) {
          const prunedItems = pruneFeedItems(feed.items || [], {
            maxAgeMs: FEED_EXPIRATION_MS,
            nowMs: now,
            completedAnimeProfiles,
          });

          // Si el feed no es requerido y tras podar ítems completados quedó vacío, se descarta
          if (isRequired || prunedItems.length > 0) {
            nextFeeds[key] = {
              ...feed,
              items: prunedItems,
            };
          }
        }
      });

      const errors = [];
      let latestFetch = null;

      try {
        // Paralelizar con concurrencia limitada para respetar rate-limits de Nyaa
        const CONCURRENCY = 2;
        for (let i = 0; i < requiredFeeds.length; i += CONCURRENCY) {
          if (requestId !== requestIdRef.current) return;

          const batch = requiredFeeds.slice(i, i + CONCURRENCY);
          const results = await Promise.allSettled(
            batch.map((feed) =>
              fetchNyaaFeed({
                fansub: feed.fansub,
                query: feed.query,
                category: feed.category,
                force,
                ttlMs: CACHE_DURATION,
              }),
            ),
          );

          if (requestId !== requestIdRef.current) return;

          results.forEach((result, idx) => {
            const feed = batch[idx];
            const previousFeed = feedsRef.current[feed.key];
            if (result.status === 'fulfilled') {
              const incoming = result.value.data || [];
              const mergedItems = mergeFeedItems(previousFeed?.items || [], incoming);
              const prunedItems = pruneFeedItems(mergedItems, {
                maxAgeMs: FEED_EXPIRATION_MS,
                nowMs: now,
                completedAnimeProfiles,
              });
              nextFeeds[feed.key] = {
                ...feed,
                items: prunedItems,
                lastFetch: result.value.timestamp,
                error: null,
              };
              latestFetch = Math.max(latestFetch || 0, result.value.timestamp || 0);
            } else {
              console.error('[TorrentContext] Feed error:', feed.fansub, result.reason);
              nextFeeds[feed.key] = {
                ...feed,
                items: previousFeed?.items || [],
                lastFetch: previousFeed?.lastFetch || null,
                error:
                  typeof result.reason === 'string'
                    ? result.reason
                    : `Error al obtener torrents de ${feed.fansub}.`,
              };
              errors.push(nextFeeds[feed.key].error);
            }
          });
        }

        if (requestId !== requestIdRef.current) return;

        // Anti-carrera: ingestTorrentItems escribe feedsRef durante el ciclo, asi
        // que el commit fusiona contra el estado ACTUAL en lugar de pisarlo con el
        // snapshot. Los feeds aparecidos en paralelo se preservan solo si siguen
        // siendo retenibles (mismo criterio que aplica el snapshot).
        const currentFeeds = feedsRef.current || {};
        const committedFeeds = {};
        Object.entries(nextFeeds).forEach(([key, feed]) => {
          const previousFeed = currentFeeds[key];
          committedFeeds[key] = {
            ...feed,
            items: mergeFeedItems(previousFeed?.items || [], feed.items || []),
          };
        });
        Object.entries(currentFeeds).forEach(([key, feed]) => {
          if (committedFeeds[key]) return;
          const lastFetchNum = Number(feed?.lastFetch);
          const isRecent =
            !Number.isFinite(lastFetchNum) || lastFetchNum <= 0 || Date.now() - lastFetchNum < FEED_EXPIRATION_MS;
          const hasItems = Array.isArray(feed?.items) && feed.items.length > 0;
          if (isRecent && hasItems) committedFeeds[key] = feed;
        });

        feedsRef.current = committedFeeds;
        setFeedsByKey(committedFeeds);
        setData(Object.values(committedFeeds).flatMap((feed) => feed.items || []));
        setLastFetch(latestFetch || null);
        savePersistedFeeds(committedFeeds);

        if (errors.length > 0) {
          setError(errors[0]);
          consecutiveErrorsRef.current += 1;
        } else {
          setError(null);
          consecutiveErrorsRef.current = 0;
        }
      } catch (cycleError) {
        // Errores inesperados del ciclo (p.ej. `result.value` undefined en un
        // fulfilled): se loguean para no quedar como unhandled rejection; el
        // finally de abajo decide si re-agendar según el estado del request.
        console.error('[TorrentContext] Ciclo inesperado:', cycleError);
      } finally {
        // Los requests obsoletos no tocan estado ni re-agendan: el request
        // más nuevo se encarga. Se evita `return` en finally para no pisar
        // resultados previos (no-unsafe-finally).
        if (requestId === requestIdRef.current) {
          setIsLoading(false);

          const nextDelay =
            errors.length > 0 && consecutiveErrorsRef.current < 3
              ? 30000 // 30 segundos si hay un error transitorio
              : CACHE_DURATION; // 10 minutos si todo va bien o si ya falló 3 veces

          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => {
            if (typeof document !== 'undefined' && document.hidden) return;
            void runFeedCycle(false);
          }, nextDelay);
        }
      }
    },
    [requiredFeeds, resetFeedState, storeData.myAnimes, storeLoading],
  );

  const getFeedForFansub = useCallback((fansubName) => {
    if (!fansubName) return null;

    return (
      Object.values(feedsRef.current).find(
        (feed) => feed.fansub.toLowerCase() === fansubName.toLowerCase(),
      ) || null
    );
  }, []);

  const getItemsForFansub = useCallback(
    (fansubName) => {
      if (!fansubName) return [];
      const normalizedTarget = fansubName.toLowerCase();
      const matchingFeeds = Object.values(feedsRef.current || {}).filter(
        (feed) => feed.fansub && feed.fansub.toLowerCase() === normalizedTarget,
      );
      if (matchingFeeds.length === 0) return [];
      if (matchingFeeds.length === 1) return matchingFeeds[0].items || [];

      let combined = [];
      matchingFeeds.forEach((feed) => {
        combined = mergeFeedItems(combined, feed.items || []);
      });
      return combined;
    },
    [],
  );

  const getItemsForAnime = useCallback(
    (anime) => {
      if (!anime) return [];
      const sourceFansub = getEffectiveTorrentSourceFansub(anime, principalFansub);
      return sourceFansub ? getItemsForFansub(sourceFansub) : [];
    },
    [getItemsForFansub, principalFansub],
  );

  const ingestTorrentItems = useCallback((fansubName, newItems) => {
    if (!fansubName || !Array.isArray(newItems) || newItems.length === 0) return;

    const currentFeeds = feedsRef.current || {};
    const normalizedTarget = fansubName.toLowerCase();
    const targetFeedEntry = Object.entries(currentFeeds).find(
      ([, feed]) => feed.fansub && feed.fansub.toLowerCase() === normalizedTarget,
    );

    let targetKey;
    let existingFeed;

    if (targetFeedEntry) {
      [targetKey, existingFeed] = targetFeedEntry;
    } else {
      targetKey = `${normalizedTarget}::__ingested__::1_2`;
      existingFeed = { fansub: fansubName, key: targetKey, items: [] };
    }

    const merged = mergeFeedItems(existingFeed.items || [], newItems);
    const completedAnimeProfiles = buildCompletedAnimeProfiles(storeData.myAnimes);
    const pruned = pruneFeedItems(merged, {
      maxAgeMs: DEFAULT_FEED_EXPIRATION_MS,
      nowMs: Date.now(),
      completedAnimeProfiles,
    });
    const updatedFeed = {
      ...existingFeed,
      items: pruned,
      lastFetch: Date.now(),
    };

    const nextFeeds = {
      ...currentFeeds,
      [targetKey]: updatedFeed,
    };

    feedsRef.current = nextFeeds;
    setFeedsByKey(nextFeeds);
    setData(Object.values(nextFeeds).flatMap((f) => f.items || []));
    savePersistedFeeds(nextFeeds);
  }, [storeData.myAnimes]);

  useEffect(() => {
    if (storeLoading) return;

    if (requiredFeeds.length === 0) {
      resetFeedState(true);
      return;
    }

    runFeedCycle(false);

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        runFeedCycle(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      // Invalidar el request en vuelo: sin esto, un ciclo que resuelva tras el
      // desmontaje encontraría su guarda vigente y re-agendaría un nuevo ciclo
      // (loop de fetches en background post-unmount).
      requestIdRef.current += 1;
    };
  }, [requiredFeeds, resetFeedState, runFeedCycle, storeLoading]);

  const refresh = useCallback((fansub = null) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    consecutiveErrorsRef.current = 0;
    clearNyaaCache(fansub);
    return runFeedCycle(true);
  }, [runFeedCycle]);

  const value = useMemo(
    () => ({
      data,
      torrentData: data,
      isLoading,
      error,
      lastFetch,
      principalFansub,
      preferredRes,
      getFeedForFansub,
      getItemsForFansub,
      getItemsForAnime,
      ingestTorrentItems,
      refresh,
    }),
    [
      data,
      isLoading,
      error,
      lastFetch,
      principalFansub,
      preferredRes,
      getFeedForFansub,
      getItemsForFansub,
      getItemsForAnime,
      ingestTorrentItems,
      refresh,
    ],
  );

  return <TorrentContext.Provider value={value}>{children}</TorrentContext.Provider>;
}

export function useTorrent() {
  const context = useContext(TorrentContext);
  if (!context) throw new Error('useTorrent debe usarse dentro de TorrentProvider');
  return context;
}
