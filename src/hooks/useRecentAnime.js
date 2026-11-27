import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import i18n from "../i18n";
import { getAnimeDetailsBatch } from "../services/api";
import { resolveAnimeMalId } from "../utils/animeEntry";

const RECENT_DAYS = 14;
const RECENT_MS = RECENT_DAYS * 24 * 60 * 60 * 1000;
const EXTRA_CACHE_MS = 60 * 60 * 1000;
const MAX_RECENT_CACHE_SIZE = 200;
const recentAnimeCache = new Map();

function setRecentCache(id, data, timestamp = Date.now()) {
  if (recentAnimeCache.size >= MAX_RECENT_CACHE_SIZE) {
    const oldestKey = recentAnimeCache.keys().next().value;
    if (oldestKey !== undefined) recentAnimeCache.delete(oldestKey);
  }
  recentAnimeCache.set(id, { data, timestamp });
}

function getAnimeId(anime) {
  const raw = resolveAnimeMalId(anime);
  if (raw === null || raw === undefined) return NaN;
  const id = Number(raw);
  return Number.isFinite(id) ? id : NaN;
}

function mergeWithStoredFallback(remoteAnime, storedFallback) {
  const remoteIds = new Set(remoteAnime.map(getAnimeId));
  const fallbackOnly = storedFallback.filter((anime) => !remoteIds.has(getAnimeId(anime)));
  return [...remoteAnime, ...fallbackOnly];
}

function isRecentlyRelevantAnime(anime, now) {
  if (!anime) return false;

  const status = String(anime.status || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const isAiring =
    status === "airing" ||
    status === "releasing" ||
    status === "en emision";

  if (isAiring || anime.nextAiringEpisode) {
    return true;
  }

  // Verificar episodeAirDates (fuente más confiable que endDate).
  // Si algún episodio fue registrado dentro de los últimos 14 días, la serie es reciente.
  const airDates = anime?.episodeAirDates;
  if (airDates && typeof airDates === "object") {
    const hasRecentEpisode = Object.values(airDates).some(
      (timestamp) => Number.isFinite(timestamp) && now - timestamp < RECENT_MS,
    );
    if (hasRecentEpisode) return true;
  }

  const isFinished = status === "finished airing" || status === "completed" || status === "finalizado";
  if (!isFinished || !anime.endDate?.year) {
    return false;
  }

  const finishedAt = new Date(
    anime.endDate.year,
    Math.max((anime.endDate.month || 1) - 1, 0),
    anime.endDate.day || 1,
  ).getTime();

  return Number.isFinite(finishedAt) && now - finishedAt < RECENT_MS;
}

export function useRecentAnime(seasonalAnime, myAnimes, options = {}) {
  const { seasonalLoading = false } = options;
  const [extraAnime, setExtraAnime] = useState([]);
  const [loadingExtra, setLoadingExtra] = useState(false);
  const [errorExtra, setErrorExtra] = useState(null);

  const seasonalIds = useMemo(() => new Set(seasonalAnime.map(getAnimeId)), [seasonalAnime]);

  const missingIds = useMemo(() => {
    // Si la temporada está cargando activamente y aún no tenemos animes estacionales en memoria,
    // esperamos a que cargue la temporada para no asumir falsamente que toda la biblioteca falta.
    if (seasonalLoading && seasonalAnime.length === 0) {
      return [];
    }

    const now = Date.now();
    return Object.entries(myAnimes || {})
      .map(([entryKey, anime]) => {
        const id = getAnimeId(anime) || Number(entryKey);
        if (!Number.isFinite(id) || seasonalIds.has(id)) return null;

        // Si ya tenemos la serie registrada y sabemos que finalizó hace tiempo
        // (sin episodios recientes ni emisión activa), no se consulta a AniList.
        if (anime && anime.status && !isRecentlyRelevantAnime(anime, now)) {
          return null;
        }

        return id;
      })
      .filter(Boolean);
  }, [myAnimes, seasonalIds, seasonalLoading, seasonalAnime.length]);

  // Clave de contenido (no de identidad) con los únicos campos que afectan
  // a `isRecentlyRelevantAnime`: si solo cambió un campo irrelevante del store
  // (título, carpeta, etc.), `storedFallback` no debe recrearse ni re-fetchearse.
  const relevantContentKey = useMemo(() => {
    return missingIds
      .map((id) => {
        const anime = myAnimes?.[id] || myAnimes?.[String(id)];
        if (!anime) return `${id}:none`;
        return [
          id,
          anime.status ?? "",
          anime.nextAiringEpisode?.episode ?? "",
          anime.endDate?.year ?? "",
          anime.endDate?.month ?? "",
          anime.endDate?.day ?? "",
          anime.episodeAirDates ? JSON.stringify(anime.episodeAirDates) : "",
        ].join(":");
      })
      .join("|");
  }, [missingIds, myAnimes]);

  const storedFallback = useMemo(() => {
    return missingIds
      .map((id) => myAnimes?.[id] || myAnimes?.[String(id)] || null)
      .filter(Boolean)
      .filter((anime) => isRecentlyRelevantAnime(anime, Date.now()));
    // Intencional: el contenido relevante ya está capturado en `relevantContentKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [relevantContentKey]);

  // Refs para que `fetchExtra` lea el estado actual sin cambiar su identidad:
  // así el useEffect no re-corre ante cualquier escritura del store.
  const myAnimesRef = useRef(myAnimes);
  const storedFallbackRef = useRef(storedFallback);
  myAnimesRef.current = myAnimes;
  storedFallbackRef.current = storedFallback;

  const fetchExtra = useCallback(async (ids, signalObj = { active: true }, options = {}) => {
    const now = Date.now();
    const uncachedIds = options.force
      ? ids
      : ids.filter((id) => {
          const entry = recentAnimeCache.get(id);
          return !entry || !entry.timestamp || now - entry.timestamp >= EXTRA_CACHE_MS;
        });

    if (!options.force && uncachedIds.length === 0) {
      const cachedList = ids.map((id) => recentAnimeCache.get(id)?.data).filter(Boolean);
      const merged = mergeWithStoredFallback(cachedList, storedFallbackRef.current);
      setExtraAnime(merged);
      setLoadingExtra(false);
      setErrorExtra(null);
      return merged;
    }

    setLoadingExtra(true);
    try {
      setErrorExtra(null);

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        if (storedFallbackRef.current?.length) {
          setExtraAnime(storedFallbackRef.current);
        }
        setLoadingExtra(false);
        return storedFallbackRef.current || [];
      }

      const results = uncachedIds.length > 0 ? await getAnimeDetailsBatch(uncachedIds) : [];
      const fetchTime = Date.now();

      (results || []).forEach((anime) => {
        const id = getAnimeId(anime);
        if (id) {
          setRecentCache(id, anime, fetchTime);
        }
      });

      // Cachear los no encontrados para no volver a consultarlos en vano
      uncachedIds.forEach((id) => {
        if (!recentAnimeCache.has(id)) {
          setRecentCache(id, null, fetchTime);
        }
      });

      if (!signalObj.active) return;

      const allResolved = ids
        .map((id) => recentAnimeCache.get(id)?.data)
        .filter(Boolean)
        .filter((anime) => {
          const id = getAnimeId(anime);
          const stored = myAnimesRef.current?.[id] || myAnimesRef.current?.[String(id)];
          const enriched = stored?.episodeAirDates
            ? { ...anime, episodeAirDates: stored.episodeAirDates }
            : anime;
          return isRecentlyRelevantAnime(enriched, fetchTime);
        });

      const nextExtraAnime = mergeWithStoredFallback(allResolved, storedFallbackRef.current);
      setExtraAnime(nextExtraAnime);
      setErrorExtra(
        nextExtraAnime.length === 0
          ? {
              kind: "empty",
              message: i18n.t("pages.errors.anilistRecentEmpty"),
            }
          : null,
      );
      return nextExtraAnime;
    } catch (e) {
      if (!signalObj.active) return;
      console.error("[useRecentAnime] Error fetching extra:", e);
      if (storedFallbackRef.current?.length) {
        setExtraAnime(storedFallbackRef.current);
      }
      setErrorExtra({ kind: "network", message: e?.message || i18n.t("pages.errors.extraFetchError") });
    } finally {
      if (signalObj.active) setLoadingExtra(false);
    }
  }, []);

  useEffect(() => {
    if (missingIds.length === 0) {
      setExtraAnime([]);
      setErrorExtra(null);
      setLoadingExtra(false);
      return;
    }

    setExtraAnime(storedFallback);
    const signalObj = { active: true };
    fetchExtra(missingIds, signalObj);

    return () => {
      signalObj.active = false;
    };
    // Intencional: la dep es `missingIds.join(",")` (contenido, no identidad)
    // para no re-fetchear cuando el array se recrea con los mismos ids.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedFallback, missingIds.join(","), fetchExtra]);

  const allAiringAnime = useMemo(() => {
    const combined = [...seasonalAnime];
    const existingIds = new Set(seasonalAnime.map(getAnimeId));

    extraAnime.forEach((a) => {
      const id = getAnimeId(a);
      if (!existingIds.has(id)) {
        combined.push(a);
      }
    });

    return combined;
  }, [seasonalAnime, extraAnime]);

  const retrySignalRef = useRef(null);

  useEffect(
    () => () => {
      // Al desmontar, invalidar el signal del reintento en vuelo.
      if (retrySignalRef.current) retrySignalRef.current.active = false;
    },
    [],
  );

  const retryExtra = useCallback(() => {
    if (missingIds.length > 0) {
      // Solo el ultimo reintento puede escribir estado: invalidar el anterior.
      if (retrySignalRef.current) retrySignalRef.current.active = false;
      const signal = { active: true };
      retrySignalRef.current = signal;
      return fetchExtra(missingIds, signal, { force: true });
    }
  }, [missingIds, fetchExtra]);

  return { allAiringAnime, loadingExtra, errorExtra, retryExtra };
}
