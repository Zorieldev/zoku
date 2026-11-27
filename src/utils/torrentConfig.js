import { PRESET_FANSUBS_DETAIL } from "../constants";

function normalizeFansubEntry(entry = {}, fallback = null) {
  const detail = fallback || getFansubDetail(entry.name);
  const nyaaCategory = entry.nyaaCategory || detail.nyaaCategory;
  const language = entry.language || detail.defaultLang;
  const useResolutionFilter =
    nyaaCategory === "1_3"
      ? false
      : typeof entry.useResolutionFilter === "boolean"
        ? entry.useResolutionFilter
        : typeof detail.useResolutionFilter === "boolean"
          ? detail.useResolutionFilter
          : true;

  return {
    ...entry,
    name: entry.name || detail.name,
    language,
    nyaaCategory,
    useResolutionFilter,
  };
}

export function getPrincipalFansub(settings) {
  return settings?.torrent?.fansubs?.find((f) => f.principal)?.name ?? null;
}

/**
 * Devuelve el array completo de fansubs configurados.
 * Incluye cache de última referencia para evitar re-normalización
 * cuando múltiples funciones llaman a getAllFansubs en el mismo ciclo.
 * @param {object} settings
 * @returns {Array<{name: string, principal: boolean, language?: string}>}
 */
let _lastRawFansubs = null;
let _lastNormalized = [];
export function getAllFansubs(settings) {
  const raw = settings?.torrent?.fansubs ?? [];
  if (raw === _lastRawFansubs) return _lastNormalized;
  _lastRawFansubs = raw;
  _lastNormalized = raw.map((fansub) => normalizeFansubEntry(fansub));
  return _lastNormalized;
}

/**
 * Devuelve los fansubs filtrados por idioma.
 * Si un fansub no tiene campo language, se asume "en".
 * @param {object} settings
 * @param {"en"|"es"} lang
 * @returns {Array<{name: string, principal: boolean, language?: string}>}
 */
export function getFansubsByLanguage(settings, lang) {
  return getAllFansubs(settings).filter((f) => (f.language || "en") === lang);
}

export function getPreferredResolution(settings) {
  return settings?.torrent?.resolution ?? "1080p";
}

export function isSpanishUser(settings) {
  return settings?.torrent?.language === "es";
}

export function hasConfiguredFansubs(settings) {
  return (settings?.torrent?.fansubs?.length ?? 0) > 0;
}

/**
 * Devuelve la categoría de Nyaa para un fansub específico.
 * Prioridad: campo del fansub > PRESET_FANSUBS_DETAIL > categoría default según langMode.
 * @param {object} settings
 * @param {string} fansubName
 * @param {"en"|"es"} langMode — usado como fallback si no hay categoría definida
 * @returns {"1_2"|"1_3"}
 */
export function getNyaaCategoryForFansub(settings, fansubName, langMode = "en") {
  const fansubs = getAllFansubs(settings);
  const fansub = fansubs.find((f) => f.name.toLowerCase() === fansubName.toLowerCase());

  if (fansub?.nyaaCategory) return fansub.nyaaCategory;

  const preset = PRESET_FANSUBS_DETAIL.find(
    (p) => p.name.toLowerCase() === fansubName.toLowerCase(),
  );
  if (preset) return preset.nyaaCategory;

  return langMode === "es" ? "1_3" : "1_2";
}

export function isSpanishCapableFansub(settings, fansubName) {
  const fansubs = getAllFansubs(settings);
  const fansub = fansubs.find((f) => f.name.toLowerCase() === fansubName.toLowerCase());

  if (fansub?.language === "es") return true;

  // Si tiene nyaaCategory "1_3", sube en non-english (probablemente .es)
  if (fansub?.nyaaCategory === "1_3") return true;

  const preset = PRESET_FANSUBS_DETAIL.find(
    (p) => p.name.toLowerCase() === fansubName.toLowerCase(),
  );
  if (preset?.hasSpanishSubs) return true;

  return false;
}

/**
 * Obtiene el detalle de un fansub desde presets o valores default.
* @param {string} name
 * @returns {{ name: string, defaultLang: string, nyaaCategory: string, hasSpanishSubs: boolean, useResolutionFilter: boolean }}
 */
export function getFansubDetail(name) {
  const preset = PRESET_FANSUBS_DETAIL.find(
    (p) => p.name.toLowerCase() === name.toLowerCase(),
  );
  if (preset) return preset;
  return { name, defaultLang: "en", nyaaCategory: "1_2", hasSpanishSubs: false, useResolutionFilter: true };
}

export function getFansubConfig(settings, fansubName) {
  if (!fansubName) return null;
  return getAllFansubs(settings).find((fansub) => fansub.name.toLowerCase() === fansubName.toLowerCase()) || null;
}

export function getFansubUseResolutionFilter(settings, fansubName) {
  const config = getFansubConfig(settings, fansubName);
  if (config) {
    return config.nyaaCategory === "1_3" ? false : Boolean(config.useResolutionFilter);
  }

  const detail = getFansubDetail(fansubName);
  return detail.nyaaCategory === "1_3" ? false : Boolean(detail.useResolutionFilter);
}

const RECENT_FEED_GRACE_PERIOD_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Devuelve true si un anime se considera finalizado para propósitos de feeds.
 * Un anime finalizado sigue requiriendo feeds si tiene episodios emitidos
 * en los últimos 14 días (para coincidir con la ventana de Recientes) y el usuario
 * no lo ha marcado explícitamente como COMPLETED o DROPPED.
 * @param {object} anime
 * @param {number} [nowMs=Date.now()]
 * @returns {boolean}
 */
export function isAnimeFinishedForFeeds(anime, nowMs = Date.now()) {
  if (!anime) return false;
  const userStatus = (anime.userStatus || "").toUpperCase();
  if (userStatus === "COMPLETED" || userStatus === "DROPPED") return true;

  const animeStatus = (anime.status || "").toUpperCase();
  const isFinished =
    animeStatus === "FINISHED AIRING" ||
    animeStatus === "FINISHED" ||
    animeStatus === "FINALIZADO";

  if (!isFinished) return false;

  const safeNowMs = Number.isFinite(nowMs) && nowMs > 0 ? nowMs : Date.now();
  const cutoffMs = safeNowMs - RECENT_FEED_GRACE_PERIOD_MS;

  const airDates = anime.episodeAirDates;
  if (airDates && typeof airDates === "object") {
    const timestamps = Object.values(airDates)
      .map(Number)
      .filter((ts) => Number.isFinite(ts) && ts > 0);
    if (timestamps.length > 0) {
      const maxAired = Math.max(...timestamps);
      if (maxAired >= cutoffMs) {
        return false;
      }
    }
  }

  if (Array.isArray(anime.airingSchedule) && anime.airingSchedule.length > 0) {
    const scheduleTimestamps = anime.airingSchedule
      .map((entry) => Number(entry?.airedAt))
      .filter((ts) => Number.isFinite(ts) && ts > 0);
    if (scheduleTimestamps.length > 0) {
      const maxAired = Math.max(...scheduleTimestamps);
      if (maxAired >= cutoffMs) {
        return false;
      }
    }
  }

  if (anime.endDate) {
    let endMs = null;
    if (typeof anime.endDate === "object" && anime.endDate.year) {
      const y = Number(anime.endDate.year);
      const m = anime.endDate.month ? Math.max(Number(anime.endDate.month) - 1, 0) : 11;
      const d = anime.endDate.day ? Math.max(Number(anime.endDate.day), 1) : 31;
      const parsed = new Date(y, m, d, 23, 59, 59);
      if (Number.isFinite(parsed.getTime())) endMs = parsed.getTime();
    } else if (typeof anime.endDate === "string") {
      const parsed = Date.parse(anime.endDate);
      if (Number.isFinite(parsed)) endMs = parsed;
    }

    if (endMs && endMs >= cutoffMs) {
      return false;
    }
  }

  return true;
}

export function getEffectiveTorrentSourceFansub(anime, principalFansub = null) {
  return anime?.torrentSourceFansub || principalFansub || null;
}

export function buildFeedQueryForFansub(settings, fansubName, preferredResolution = "") {
  const category = getNyaaCategoryForFansub(settings, fansubName);
  if (category === "1_3") {
    return "";
  }

  return getFansubUseResolutionFilter(settings, fansubName) ? preferredResolution || "" : "";
}

export function buildTorrentFeedDefinition(settings, fansubName, preferredResolution = "") {
  if (!fansubName) return null;

  const fansub = getFansubConfig(settings, fansubName) || normalizeFansubEntry({ name: fansubName });
  const category = getNyaaCategoryForFansub(settings, fansubName, fansub.language || "en");
  const query = buildFeedQueryForFansub(settings, fansubName, preferredResolution);

  return {
    fansub: fansub.name,
    category,
    query,
    key: `${fansub.name}::${query}::${category}`.toLowerCase(),
    language: fansub.language || "en",
    useResolutionFilter: getFansubUseResolutionFilter(settings, fansubName),
    principal: Boolean(fansub.principal),
  };
}

export function getRequiredTorrentFeeds(
  myAnimes,
  settings,
  principalFansub,
  preferredResolution = "",
  nowMs = Date.now(),
) {
  const feeds = new Map();

  if (principalFansub) {
    const principalFeed = buildTorrentFeedDefinition(settings, principalFansub, preferredResolution);
    if (principalFeed) {
      feeds.set(principalFeed.key, principalFeed);
    }
  }

  Object.values(myAnimes || {}).forEach((anime) => {
    // No generar feeds secundarios para animes completados/finalizados hace más de 14 días
    if (isAnimeFinishedForFeeds(anime, nowMs)) return;

    const sourceFansub = getEffectiveTorrentSourceFansub(anime, principalFansub);
    if (!sourceFansub) return;

    const feed = buildTorrentFeedDefinition(settings, sourceFansub, preferredResolution);
    if (feed) {
      feeds.set(feed.key, feed);
    }
  });

  return Array.from(feeds.values()).sort((a, b) => {
    if (a.fansub === principalFansub) return -1;
    if (b.fansub === principalFansub) return 1;
    return a.fansub.localeCompare(b.fansub);
  });
}

export function buildPersistedFansubConfig(name, meta = {}, fallbackDetail = null) {
  const detail = fallbackDetail || getFansubDetail(name);
  return normalizeFansubEntry({
    name,
    principal: Boolean(meta.principal),
    language: meta.language || detail.defaultLang,
    nyaaCategory: meta.nyaaCategory || detail.nyaaCategory,
    useResolutionFilter:
      typeof meta.useResolutionFilter === "boolean" ? meta.useResolutionFilter : detail.useResolutionFilter,
  }, detail);
}

/**
 * Determina la categoría de Nyaa para una pestaña según settings, fansub principal e idioma.
 * @param {object} settings
 * @param {string} tab
 * @param {string|null} principalFansub
 * @param {"en"|"es"} langMode
 * @returns {"1_2"|"1_3"}
 */
export function getCategoryForTab(settings, tab, principalFansub, langMode) {
  if (tab !== "general" && tab !== principalFansub) {
    return getNyaaCategoryForFansub(settings, tab, langMode);
  }
  return langMode === "es" ? "1_3" : "1_2";
}

/**
 * Metadata para un fansub custom según la categoría de Nyaa detectada.
 * @param {"1_2"|"1_3"} category
 */
export function buildCustomFansubMeta(category) {
  const isNonEnglish = category === "1_3";
  return {
    language: isNonEnglish ? "es" : "en",
    nyaaCategory: isNonEnglish ? "1_3" : "1_2",
    useResolutionFilter: !isNonEnglish,
  };
}

/**
 * Devuelve la configuración inicial recomendada de torrents según idioma.
 * Pensada para usuarios casuales que eligen idioma sin configurar fansubs manualmente.
 * @param {"es"|"en"} lang
 */
export function getRecommendedTorrentPreset(lang = "en", preferredResolution = "1080p") {
  const normalizedLang = lang === "es" ? "es" : "en";
  const resolvedResolution = preferredResolution ?? "1080p";
  if (normalizedLang === "es") {
    const fansubNames = ["Erai-raws", "DKB"];
    const principal = "Erai-raws";
    return {
      language: "es",
      resolution: resolvedResolution,
      principal,
      fansubNames,
      fansubs: fansubNames.map((name) =>
        buildPersistedFansubConfig(name, { principal: name === principal }),
      ),
    };
  }

  const fansubNames = ["SubsPlease", "Erai-raws"];
  const principal = "SubsPlease";
  return {
    language: "en",
    resolution: resolvedResolution,
    principal,
    fansubNames,
    fansubs: fansubNames.map((name) =>
      buildPersistedFansubConfig(name, { principal: name === principal }),
    ),
  };
}
