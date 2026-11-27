import { extractBaseTitle, extractSeasonNumber, superNormalize } from "./titleIdentity";

export const MAX_FEED_ITEMS = 250;
export const DEFAULT_FEED_EXPIRATION_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Obtiene una clave única y normalizada para un ítem de torrent.
 * @param {object} item
 * @returns {string}
 */
export function getTorrentUniqueKey(item) {
  if (!item) return '';
  if (item.info_hash) return String(item.info_hash).toLowerCase().trim();
  if (item.magnet) {
    const match = item.magnet.match(/btih:([a-f0-9]{32,40})/i);
    if (match) return match[1].toLowerCase();
  }
  if (item.guid) return String(item.guid).toLowerCase().trim();
  if (item.download_url) return String(item.download_url).toLowerCase().trim();
  if (item.view_url) return String(item.view_url).toLowerCase().trim();
  return String(item.title || '')
    .toLowerCase()
    .trim();
}

/**
 * Combina ítems entrantes (nuevos) con ítems previamente conocidos,
 * deduplicando por clave única y conservando hasta `limit` ítems ordenados por fecha.
 * @param {Array} previousItems
 * @param {Array} incomingItems
 * @param {number} limit
 * @returns {Array}
 */
export function mergeFeedItems(previousItems = [], incomingItems = [], limit = MAX_FEED_ITEMS) {
  const seen = new Set();
  const merged = [];

  const safeIncoming = Array.isArray(incomingItems) ? incomingItems : [];
  const safePrevious = Array.isArray(previousItems) ? previousItems : [];

  for (const item of safeIncoming) {
    const key = getTorrentUniqueKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }

  for (const item of safePrevious) {
    const key = getTorrentUniqueKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }

  merged.sort((a, b) => {
    const dateA = a?.date ? Date.parse(a.date) : 0;
    const dateB = b?.date ? Date.parse(b.date) : 0;
    if (Number.isFinite(dateA) && Number.isFinite(dateB) && dateA !== dateB) {
      return dateB - dateA;
    }
    return 0;
  });

  return merged.slice(0, limit);
}

/**
 * Extrae perfiles compactos de animes completados o abandonados
 * para la depuración selectiva del caché de torrents.
 * @param {object} myAnimes
 * @returns {Array<{ season: number, normalizedTitles: string[] }>}
 */
export function buildCompletedAnimeProfiles(myAnimes = {}) {
  const profiles = [];
  Object.values(myAnimes || {}).forEach((anime) => {
    if (!anime) return;
    const status = (anime.userStatus || "").toUpperCase();
    if (status !== "COMPLETED" && status !== "DROPPED") return;

    const titles = [
      anime.title,
      anime.title_english,
      anime.torrentSearchTerm,
      anime.torrentAlias,
      anime.torrentTitle ? extractBaseTitle(anime.torrentTitle) : null,
      ...(Array.isArray(anime.synonyms) ? anime.synonyms : []),
    ].filter(Boolean);

    if (titles.length === 0) return;

    const season = extractSeasonNumber(anime.title, { allowTrailingNumber: true }) ?? 1;
    const normalizedTitles = titles
      .map((t) => superNormalize(extractBaseTitle(t) || t))
      .filter((t) => t.length > 2);

    if (normalizedTitles.length > 0) {
      profiles.push({
        season,
        normalizedTitles: Array.from(new Set(normalizedTitles)),
      });
    }
  });
  return profiles;
}

/**
 * Poda ítems de un feed descartando:
 * 1. Ítems cuya fecha supere `maxAgeMs` (por defecto 30 días).
 * 2. Ítems correspondientes a temporadas de series completadas o abandonadas.
 *
 * @param {Array} items
 * @param {object} options
 * @param {number} [options.maxAgeMs=DEFAULT_FEED_EXPIRATION_MS]
 * @param {number} [options.nowMs=Date.now()]
 * @param {Array} [options.completedAnimeProfiles=[]]
 * @returns {Array}
 */
export function pruneFeedItems(items = [], options = {}) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const {
    maxAgeMs = DEFAULT_FEED_EXPIRATION_MS,
    nowMs = Date.now(),
    completedAnimeProfiles = [],
  } = options;

  return items.filter((item) => {
    if (!item || !item.title) return false;

    // 1. Antigüedad máxima
    if (item.date && Number.isFinite(maxAgeMs) && maxAgeMs > 0) {
      const parsedDate = Date.parse(item.date);
      if (Number.isFinite(parsedDate) && nowMs - parsedDate >= maxAgeMs) {
        return false;
      }
    }

    // 2. Discriminación de series completadas/abandonadas por temporada
    if (completedAnimeProfiles.length > 0) {
      const itemSeason = extractSeasonNumber(item.title) ?? 1;
      const cleanItemTitle = extractBaseTitle(item.title);
      const normItem = superNormalize(cleanItemTitle);

      if (normItem) {
        for (const profile of completedAnimeProfiles) {
          if (profile.season === itemSeason) {
            const isMatch = profile.normalizedTitles.some((candidate) => {
              if (!candidate) return false;
              if (normItem === candidate) return true;
              if (normItem.length > 5 && candidate.length > 5) {
                return normItem.includes(candidate) || candidate.includes(normItem);
              }
              return false;
            });
            if (isMatch) return false;
          }
        }
      }
    }

    return true;
  });
}
