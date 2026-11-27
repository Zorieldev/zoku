const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const SCHEDULE_DRIFT_TOLERANCE_MS = 2 * 60 * 60 * 1000; // Margen para que ligeros desfases de horario no redondeen hacia arriba una semana extra
const MIN_VALID_NOW_MS = 946684800000; // 01-01-2000 — guarda contra nowMs=0 o valores inválidos

function resolveNowMs(nowMs) {
  if (!Number.isFinite(nowMs) || nowMs < MIN_VALID_NOW_MS) {
    return Date.now();
  }
  return nowMs;
}

function toFiniteNumber(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeStatus(status) {
  return String(status || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function isFinishedStatus(status) {
  return status.includes("finished") || status.includes("finalizado");
}

function isNotYetReleasedStatus(status) {
  return status.includes("not yet") || status.includes("proximamente");
}

function getAiringScheduleReleasedCount(anime, nowMs) {
  const safeNowMs = resolveNowMs(nowMs);
  const schedule = Array.isArray(anime?.airingSchedule) ? anime.airingSchedule : [];
  return schedule.reduce((highest, entry) => {
    const episode = toFiniteNumber(entry?.episode ?? entry?.ep);
    const airedAt = Number(entry?.airedAt ?? 0);
    if (!episode || !Number.isFinite(airedAt) || airedAt <= 0 || airedAt > safeNowMs) {
      return highest;
    }

    return Math.max(highest, episode);
  }, 0);
}

function hasAiredNextEpisode(nextAiringEpisode, nowMs = Date.now()) {
  const safeNowMs = resolveNowMs(nowMs);
  const airingAtSeconds = Number(nextAiringEpisode?.airingAt);
  if (!Number.isFinite(airingAtSeconds) || airingAtSeconds <= 0) {
    return false;
  }

  return airingAtSeconds * 1000 <= safeNowMs;
}

/**
 * Determina si un anime está actualmente en emisión activa.
 * Revisa el status normalizado (finished, not yet released) y la presencia
 * de nextAiringEpisode como indicador principal.
 *
 * @param {Object} anime - Objeto del anime con propiedades status y nextAiringEpisode.
 * @returns {boolean} true si el anime está en emisión activa.
 */
export function isAnimeActivelyAiring(anime, nowMs = Date.now()) {
  const status = normalizeStatus(anime?.status);
  if (isFinishedStatus(status) || isNotYetReleasedStatus(status)) {
    return false;
  }

  const nextAiring = anime?.nextAiringEpisode;
  if (nextAiring) {
    const safeNowMs = resolveNowMs(nowMs);
    if (hasAiredNextEpisode(nextAiring, safeNowMs)) {
      const schedule = Array.isArray(anime?.airingSchedule) ? anime.airingSchedule : [];
      const hasFutureSchedule = schedule.some((entry) => {
        const airedAt = Number(entry?.airedAt ?? 0);
        return Number.isFinite(airedAt) && airedAt > safeNowMs;
      });

      if (!hasFutureSchedule) {
        const total = Number(anime?.totalEpisodes || anime?.episodes || 0);
        const nextEp = Number(nextAiring.episode || 0);
        if (total > 0 && nextEp >= total) {
          return false;
        }
      }
    } else {
      return true;
    }
  }

  return (
    status.includes("airing") ||
    status.includes("releasing") ||
    status.includes("emision")
  );
}

/**
 * Calcula la cantidad de episodios ya emitidos de un anime.
 * Combina la información del airingSchedule, nextAiringEpisode,
 * el total declarado y la lista de episodios conocidos.
 * Para animes finalizados usa el máximo entre todas las fuentes;
 * para animes en emisión estima en base al schedule semanal.
 *
 * @param {Object} anime - Objeto del anime con airingSchedule, nextAiringEpisode, episodes, etc.
 * @param {number} [nowMs=Date.now()] - Timestamp para cálculos relativos (útil en tests).
 * @returns {number} Número de episodios emitidos.
 */
export function getReleasedEpisodeCount(anime, nowMs = Date.now()) {
  const safeNowMs = resolveNowMs(nowMs);
  const status = normalizeStatus(anime?.status);
  const releasedByAiringSchedule = getAiringScheduleReleasedCount(anime, safeNowMs);
  const finishedCount = Math.max(
    toFiniteNumber(anime?.episodes),
    toFiniteNumber(anime?.totalEpisodes),
    Array.isArray(anime?.episodeList) ? anime.episodeList.length : 0,
  );

  const nextAiring = anime?.nextAiringEpisode;
  const nextEpisodeNumber = toFiniteNumber(nextAiring?.episode);
  if (!nextEpisodeNumber) {
    if (isNotYetReleasedStatus(status)) {
      return 0;
    }

    if (releasedByAiringSchedule > 0 && !isFinishedStatus(status)) {
      return releasedByAiringSchedule;
    }

    return Math.max(finishedCount, releasedByAiringSchedule);
  }

  const airingAtMs = Number(nextAiring?.airingAt || 0) * 1000;
  const releasedBySchedule = hasAiredNextEpisode(nextAiring, safeNowMs)
    ? nextEpisodeNumber
    : (() => {
        if (!Number.isFinite(airingAtMs) || airingAtMs <= 0) {
          return Math.max(nextEpisodeNumber - 1, 0);
        }

        const futureEpisodes = Math.max(
          1,
          Math.ceil((airingAtMs - safeNowMs - SCHEDULE_DRIFT_TOLERANCE_MS) / WEEK_MS),
        );
        return Math.max(nextEpisodeNumber - futureEpisodes, 0);
      })();

  if (isFinishedStatus(status)) {
    return Math.max(finishedCount, releasedByAiringSchedule, releasedBySchedule);
  }

  return Math.max(releasedByAiringSchedule, releasedBySchedule);
}

/**
 * Devuelve el número máximo de episodio que el usuario puede marcar como visto.
 *
 * - Animes finalizados o no en emisión: sin restricción (Infinity).
 * - Animes en emisión activa: limitado a `getReleasedEpisodeCount`.
 * - Animes en emisión sin schedule ni total conocido: Infinity (no podemos determinar límite).
 */
export function getMaxAllowedEpisode(anime) {
  if (!isAnimeActivelyAiring(anime)) {
    return Infinity;
  }

  const releasedCount = getReleasedEpisodeCount(anime);
  if (releasedCount > 0) return releasedCount;

  // En emisión pero sin releasedCount conocido: usar total si existe
  const total = Number(anime?.episodes) || Number(anime?.totalEpisodes) || 0;
  return total > 0 ? total : Infinity;
}

/**
 * Indica si los metadatos de emisión de un anime están desactualizados,
 * comparando si hay un nextAiringEpisode cuya fecha ya pasó.
 *
 * @param {Object} anime - Objeto del anime con nextAiringEpisode.
 * @param {number} [nowMs=Date.now()] - Timestamp actual (inyectable para tests).
 * @returns {boolean} true si el anime está en emisión y el próximo episodio ya debería haber salido.
 */
export function isAiringMetadataStale(anime, nowMs = Date.now()) {
  const status = normalizeStatus(anime?.status);
  if (isFinishedStatus(status) || isNotYetReleasedStatus(status)) {
    return false;
  }
  const safeNowMs = resolveNowMs(nowMs);
  const nextAiring = anime?.nextAiringEpisode;
  return Boolean(hasAiredNextEpisode(nextAiring, safeNowMs));
}

/**
 * Obtiene la cantidad total oficial de episodios de un anime de manera confiable.
 *
 * Reglas de consistencia y auto-healing:
 * - Si está en emisión activa, el total solo es válido si proviene de `totalEpisodes` > 1 (o `episodes` > 1).
 * - Auto-healing: Si un anime en emisión activa tiene `totalEpisodes === 1` o `episodes === 1`:
 *   a) Su próximo episodio es >= 2 (`nextAiringEpisode.episode >= 2`), o
 *   b) Ya emitió más de 1 episodio (`releasedEpisodes > 1`), o
 *   c) Su formato es TV / serie ("TV", "TV_SHORT"),
 *   entonces ese "1" es un falso total proveniente de la contaminación del episodio de debut, y se normaliza a 0 (desconocido).
 * - Si el anime está finalizado, acepta el máximo entre `totalEpisodes` y `episodes`.
 *
 * @param {Object} anime - Objeto del anime.
 * @returns {number} Cantidad de episodios confirmados o 0 si es desconocido.
 */
export function getAnimeTotalEpisodes(anime) {
  if (!anime) return 0;

  const rawTotal = toFiniteNumber(anime?.totalEpisodes);
  const rawEpisodes = toFiniteNumber(anime?.episodes);
  const isAiring = isAnimeActivelyAiring(anime);

  if (isAiring) {
    const nextEp = toFiniteNumber(anime?.nextAiringEpisode?.episode);
    const format = String(anime?.format || anime?.type || "").toUpperCase();
    const isTvSeries = format === "TV" || format === "TV_SHORT";

    // Auto-healing: Si dice total 1 pero ya viene el ep 2 o es serie de TV, ese 1 es falso
    if (rawTotal === 1 && (nextEp >= 2 || isTvSeries)) {
      return 0;
    }
    if (rawEpisodes === 1 && (nextEp >= 2 || isTvSeries)) {
      return rawTotal > 1 ? rawTotal : 0;
    }

    if (rawTotal > 0) return rawTotal;
    return rawEpisodes > 1 ? rawEpisodes : 0;
  }

  // Anime finalizado o estático: máximo confirmado
  return Math.max(rawTotal, rawEpisodes, 0);
}

/**
 * Determina de forma canónica si un número de episodio es el episodio FINAL de la serie.
 *
 * Reglas estrictas:
 * 1. El número de episodio debe ser un entero positivo (> 0).
 * 2. Si el anime tiene un episodio futuro programado (`nextAiringEpisode.episode > episodeNumber`), NUNCA es final.
 * 3. Si el anime está en emisión activa (`isAnimeActivelyAiring`):
 *    - Si el total confirmado es desconocido (0): NUNCA es final.
 *    - Si el total confirmado es > 1: es final solo si `episodeNumber === total`.
 *    - Si el total confirmado es 1 (película/especial unitario): es final solo si no hay emisiones futuras.
 * 4. Si el anime está finalizado (`isFinishedStatus`):
 *    - Si tiene total confirmado: `episodeNumber >= total`.
 *    - Si el total es desconocido: es final solo si es igual al último episodio emitido conocido (`getReleasedEpisodeCount(anime)`).
 * 5. Si no está en emisión ni finalizado (ej. cancelado / pausa): es final solo si `total > 0 && episodeNumber >= total`.
 *
 * @param {Object} anime - Objeto del anime.
 * @param {number} episodeNumber - Número del episodio a evaluar.
 * @returns {boolean} true si es el episodio final, false en caso contrario.
 */
export function isAnimeFinalEpisode(anime, episodeNumber) {
  const ep = toFiniteNumber(episodeNumber);
  if (ep <= 0 || !anime) return false;

  // 1. Barrera del futuro: Si hay un próximo episodio posterior programado, NUNCA es final
  const nextAiring = anime?.nextAiringEpisode;
  const nextEpisodeNumber = toFiniteNumber(nextAiring?.episode);
  if (nextEpisodeNumber > ep) {
    return false;
  }

  const status = normalizeStatus(anime?.status);
  const isFinished = isFinishedStatus(status);
  const isAiring = isAnimeActivelyAiring(anime);
  const total = getAnimeTotalEpisodes(anime);

  // 2. Si está en emisión activa
  if (isAiring) {
    if (total <= 0) {
      // Total desconocido en emisión: NINGÚN episodio es final todavía
      return false;
    }
    if (total === 1) {
      const format = String(anime?.format || anime?.type || "").toUpperCase();
      const isSingleMedia = format === "MOVIE" || format === "SPECIAL" || format === "ONA";
      return isSingleMedia && ep === 1 && !nextEpisodeNumber;
    }
    return ep === total;
  }

  // 3. Si la serie está finalizada
  if (isFinished) {
    if (total > 0) {
      return ep >= total;
    }
    // Total desconocido pero serie finalizada: el último emitido es el final
    const released = getReleasedEpisodeCount(anime);
    return released > 0 && ep >= released;
  }

  // 4. Serie con total conocido no contemplada arriba
  if (total > 0) {
    return ep >= total;
  }

  return false;
}

const AIRING_STATUS_KEYS = {
  'en emision': 'common.airingStatus.releasing',
  releasing: 'common.airingStatus.releasing',
  finalizado: 'common.airingStatus.finished',
  finished: 'common.airingStatus.finished',
  completed: 'common.airingStatus.finished',
  proximamente: 'common.airingStatus.notYetReleased',
  not_yet_released: 'common.airingStatus.notYetReleased',
  'not yet released': 'common.airingStatus.notYetReleased',
  cancelado: 'common.airingStatus.cancelled',
  cancelled: 'common.airingStatus.cancelled',
  'en pausa': 'common.airingStatus.hiatus',
  hiatus: 'common.airingStatus.hiatus',
};

export function formatAiringStatusLabel(status, t) {
  if (!status || status === '—') return '—';
  const normalized = normalizeStatus(status);
  const key = AIRING_STATUS_KEYS[normalized];
  if (key && typeof t === 'function') {
    return t(key);
  }
  return status;
}

