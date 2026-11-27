import { calculateUserStatus, hasWatchedAllEpisodes } from './animeStatus';
import { getAnimeTotalEpisodes } from './airingStatus';
import { getEffectiveSeriesScore } from './ratings';
import { getPreferredAnimeTitle } from './animeEntry';

const STATUS_TO_MAL = Object.freeze({
  COMPLETED: 'Completed',
  WATCHING: 'Watching',
  PAUSED: 'On-Hold',
  DROPPED: 'Dropped',
  PLAN_TO_WATCH: 'Plan to Watch',
});

const FORMAT_TO_MAL_TYPE = Object.freeze({
  TV: 'TV',
  TV_SHORT: 'TV',
  MOVIE: 'Movie',
  OVA: 'OVA',
  ONA: 'ONA',
  SPECIAL: 'Special',
  MUSIC: 'Music',
});

function toPositiveInt(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function stripInvalidXmlChars(value) {
  let result = '';
  for (const ch of String(value ?? '')) {
    const code = ch.codePointAt(0);
    if (
      code !== undefined &&
      (code >= 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) &&
      code !== 0x7f
    ) {
      result += ch;
    }
  }
  return result;
}

function escapeXmlText(value) {
  return stripInvalidXmlChars(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapCdata(value) {
  const safe = stripInvalidXmlChars(value).replace(/]]>/g, ']]]]><![CDATA[>');
  return `<![CDATA[${safe}]]>`;
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

export function formatLocalYmd(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function formatMalDate(value) {
  if (typeof value !== 'string' && !(value instanceof Date) && typeof value !== 'number') {
    return null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed || trimmed === '0000-00-00') return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const parsed = new Date(trimmed);
    return Number.isFinite(parsed.getTime()) ? formatLocalYmd(parsed) : null;
  }
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isFinite(parsed.getTime()) ? formatLocalYmd(parsed) : null;
}

function parseTimestampMs(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed || trimmed === '0000-00-00') return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const localMidday = new Date(`${trimmed}T12:00:00`).getTime();
      return Number.isFinite(localMidday) ? localMidday : null;
    }
  }
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function resolveStartDate(anime) {
  const candidates = [];
  const pushCandidate = (raw) => {
    const formatted = formatMalDate(raw);
    if (!formatted) return;
    const ms = parseTimestampMs(raw) ?? parseTimestampMs(`${formatted}T00:00:00`);
    candidates.push({ formatted, ms: ms ?? Number.MAX_SAFE_INTEGER });
  };

  pushCandidate(anime?.startedAt);
  if (Array.isArray(anime?.watchHistory)) {
    for (const entry of anime.watchHistory) {
      pushCandidate(entry?.watchedAt);
    }
  }

  if (candidates.length === 0) return '0000-00-00';
  candidates.sort((a, b) => a.ms - b.ms || a.formatted.localeCompare(b.formatted));
  return candidates[0].formatted;
}

function resolveFinishDate(anime, userStatus) {
  if (userStatus !== 'COMPLETED') return '0000-00-00';
  const fromCompletedAt = formatMalDate(anime?.completedAt);
  if (fromCompletedAt) return fromCompletedAt;

  if (Array.isArray(anime?.watchHistory) && anime.watchHistory.length > 0) {
    const candidates = [];
    for (const entry of anime.watchHistory) {
      const formatted = formatMalDate(entry?.watchedAt);
      if (!formatted) continue;
      const ms = parseTimestampMs(entry?.watchedAt) ?? parseTimestampMs(`${formatted}T00:00:00`);
      candidates.push({ formatted, ms: ms ?? 0 });
    }
    if (candidates.length > 0) {
      candidates.sort((a, b) => b.ms - a.ms || b.formatted.localeCompare(a.formatted));
      return candidates[0].formatted;
    }
  }

  return '0000-00-00';
}

function resolveWatchedEpisodeCount(anime, totalEpisodes, userStatus) {
  if (userStatus === 'COMPLETED' && totalEpisodes > 0) {
    return totalEpisodes;
  }

  const rawWatched = Array.isArray(anime?.watchedEpisodes) ? anime.watchedEpisodes : [];
  const positiveUnique = new Set();
  const nonNegativeUnique = new Set();

  for (const value of rawWatched) {
    if (Number.isSafeInteger(value) && value >= 0) {
      nonNegativeUnique.add(value);
      if (value > 0) positiveUnique.add(value);
    }
  }

  let count = positiveUnique.size;
  if (count === 0 && nonNegativeUnique.size > 0 && totalEpisodes > 0 && hasWatchedAllEpisodes(anime, totalEpisodes)) {
    count = nonNegativeUnique.size;
  }

  if (totalEpisodes > 0) {
    return Math.min(count, totalEpisodes);
  }
  return count;
}

const VALID_SCORE_ROUNDINGS = new Set(['nearest', 'up', 'down']);

export function normalizeMalScoreRounding(value) {
  return VALID_SCORE_ROUNDINGS.has(value) ? value : 'nearest';
}

export function resolveMalScore(anime, scoreRounding = 'nearest') {
  const effective = getEffectiveSeriesScore(anime);
  if (effective === null || effective === undefined || !Number.isFinite(effective) || effective <= 0) {
    return { rawScore: null, exportedScore: 0 };
  }

  const rawScore = Math.round(effective * 10) / 10;
  let rounded;
  if (scoreRounding === 'up') {
    rounded = Math.ceil(rawScore);
  } else if (scoreRounding === 'down') {
    rounded = Math.floor(rawScore);
  } else {
    rounded = Math.round(rawScore);
  }

  return {
    rawScore,
    exportedScore: Math.min(10, Math.max(1, rounded)),
  };
}

function resolveSeriesType(anime) {
  const raw = String(anime?.format || anime?.type || 'TV').trim().toUpperCase();
  return FORMAT_TO_MAL_TYPE[raw] || 'TV';
}

function getUniqueWatchedCountForDedupe(anime) {
  if (!Array.isArray(anime?.watchedEpisodes)) return 0;
  const unique = new Set();
  for (const ep of anime.watchedEpisodes) {
    if (Number.isSafeInteger(ep) && ep >= 0) unique.add(ep);
  }
  return unique.size;
}

function pickPreferredEntry(current, candidate) {
  const currentWatched = getUniqueWatchedCountForDedupe(current);
  const candidateWatched = getUniqueWatchedCountForDedupe(candidate);
  if (candidateWatched !== currentWatched) {
    return candidateWatched > currentWatched ? candidate : current;
  }
  const currentUpdated = parseTimestampMs(current?.lastUpdated) ?? 0;
  const candidateUpdated = parseTimestampMs(candidate?.lastUpdated) ?? 0;
  return candidateUpdated > currentUpdated ? candidate : current;
}

function isValidExportSnapshot(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function buildMalExportItemFingerprint(item) {
  return JSON.stringify([
    item.malStatus,
    item.watchedEpisodes,
    item.exportedScore,
    item.startDate,
    item.finishDate,
    item.comments,
  ]);
}

export function buildMalExportSnapshot(
  plan,
  previousSnapshot = null,
  { merge = false, myAnimes = null } = {},
) {
  if (merge && !isValidExportSnapshot(previousSnapshot)) {
    return previousSnapshot ?? null;
  }

  let base = {};
  if (merge && isValidExportSnapshot(previousSnapshot)) {
    if (myAnimes && typeof myAnimes === 'object' && !Array.isArray(myAnimes)) {
      const activeMalIds = new Set();
      for (const anime of Object.values(myAnimes)) {
        const malId = resolveExportableMalId(anime);
        if (malId) activeMalIds.add(String(malId));
      }
      for (const [malId, fingerprint] of Object.entries(previousSnapshot)) {
        if (activeMalIds.has(malId)) {
          base[malId] = fingerprint;
        }
      }
    } else {
      base = { ...previousSnapshot };
    }
  }

  for (const item of plan?.items || []) {
    if (!item?.malId) continue;
    base[String(item.malId)] = buildMalExportItemFingerprint(item);
  }
  return base;
}

function getAnimeActivityTimestamps(anime) {
  if (!anime || typeof anime !== 'object') return [];
  const timestamps = [];
  const push = (raw) => {
    const ms = parseTimestampMs(raw);
    if (ms !== null) timestamps.push(ms);
  };

  // Un refresco automático o manual de metadatos no cambia datos exportables de seguimiento.
  if (anime.lastUpdated !== anime.lastMetadataFetch && anime.lastUpdated !== anime.lastExtendedFetch) {
    push(anime.lastUpdated);
  }
  push(anime.completedAt);
  push(anime.startedAt);
  push(anime.addedAt);

  if (Array.isArray(anime.watchHistory)) {
    for (const entry of anime.watchHistory) {
      push(entry?.watchedAt);
    }
  }

  if (anime.episodeRatings && typeof anime.episodeRatings === 'object' && !Array.isArray(anime.episodeRatings)) {
    for (const rating of Object.values(anime.episodeRatings)) {
      push(rating?.updatedAt);
    }
  }

  timestamps.sort((a, b) => a - b);
  return timestamps;
}

function parseDateBoundaryMs(ymd, endOfDay = false) {
  if (typeof ymd !== 'string') return null;
  const trimmed = ymd.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const parsed = new Date(`${trimmed}${endOfDay ? 'T23:59:59.999' : 'T00:00:00.000'}`).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function isDateRangeInvalid(dateFrom, dateTo) {
  const fromTrimmed = typeof dateFrom === 'string' ? dateFrom.trim() : '';
  const toTrimmed = typeof dateTo === 'string' ? dateTo.trim() : '';
  if (!fromTrimmed || !toTrimmed) return false;
  return fromTrimmed > toTrimmed;
}

function matchesExportDateFilter(anime, { scope = 'all', sinceIso = null, dateFrom = '', dateTo = '' } = {}) {
  if (scope === 'all') return true;

  const timestamps = getAnimeActivityTimestamps(anime);

  if (scope === 'sinceLastExport') {
    const sinceMs = parseTimestampMs(sinceIso);
    if (sinceMs === null) return true;
    return timestamps.some((ms) => ms > sinceMs);
  }

  if (scope === 'dateRange') {
    if (isDateRangeInvalid(dateFrom, dateTo)) return false;
    const fromMs = parseDateBoundaryMs(dateFrom, false);
    const toMs = parseDateBoundaryMs(dateTo, true);
    if (fromMs === null && toMs === null) return true;
    return timestamps.some(
      (ms) => (fromMs === null || ms >= fromMs) && (toMs === null || ms <= toMs),
    );
  }

  return true;
}

/**
 * Resuelve un ID verificado de MyAnimeList y la razón de omisión si no está disponible.
 * Nunca devuelve un respaldo ambiguo donde malId === anilistId en entradas heredadas.
 *
 * @param {Object} anime - Entrada de anime almacenada.
 * @returns {{ malId: number|null, reason: 'confirmed'|'no_mal_id'|'unconfirmed_legacy' }}
 */
export function resolveExportableMalIdInfo(anime) {
  if (!anime || typeof anime !== 'object') {
    return { malId: null, reason: 'no_mal_id' };
  }

  if (Object.hasOwn(anime, 'confirmedMalId')) {
    const confirmed = toPositiveInt(anime.confirmedMalId);
    return confirmed
      ? { malId: confirmed, reason: 'confirmed' }
      : { malId: null, reason: 'no_mal_id' };
  }

  const mal = toPositiveInt(anime.malId ?? anime.mal_id);
  if (!mal) {
    return { malId: null, reason: 'no_mal_id' };
  }

  const ani = toPositiveInt(anime.anilistId);
  if (!ani || mal !== ani) {
    return { malId: mal, reason: 'confirmed' };
  }

  return { malId: null, reason: 'unconfirmed_legacy' };
}

/**
 * Resuelve un ID verificado de MyAnimeList para exportación.
 * Nunca devuelve un respaldo ambiguo donde malId === anilistId en entradas heredadas.
 *
 * @param {Object} anime - Entrada de anime almacenada.
 * @returns {number|null} ID de MAL confirmado o null si no está verificado.
 */
export function resolveExportableMalId(anime) {
  return resolveExportableMalIdInfo(anime).malId;
}

export function summarizeMalExportableAnimes(myAnimes) {
  const plan = buildMalExportPlan(myAnimes);
  return {
    totalCount: plan.totalCount,
    exportableCount: plan.exportedCount,
    skippedCount: plan.skippedCount,
  };
}

export function buildMalExportFilename(date = new Date()) {
  const safeDate = date instanceof Date && Number.isFinite(date.getTime()) ? date : new Date();
  return `zoku-anime-list-${formatLocalYmd(safeDate)}.xml`;
}

export function buildMalExportPlan(
  myAnimes,
  {
    titleLanguage = 'romaji',
    scope = 'all',
    sinceIso = null,
    lastExportSnapshot = null,
    dateFrom = '',
    dateTo = '',
    scoreRounding = 'nearest',
  } = {},
) {
  const counts = {
    watching: 0,
    completed: 0,
    onhold: 0,
    dropped: 0,
    plantowatch: 0,
  };

  const emptyResult = (extra = {}) => ({
    invalidDateRange: false,
    totalCount: 0,
    matchedCount: 0,
    exportedCount: 0,
    skippedCount: 0,
    excludedByFilterCount: 0,
    items: [],
    skippedItems: [],
    skippedTitles: [],
    counts,
    ...extra,
  });

  if (!myAnimes || typeof myAnimes !== 'object' || Array.isArray(myAnimes)) {
    return emptyResult();
  }

  const allEntries = Object.entries(myAnimes).filter(
    ([, anime]) => anime && typeof anime === 'object' && !Array.isArray(anime),
  );
  const totalCount = allEntries.length;

  if (scope === 'dateRange' && isDateRangeInvalid(dateFrom, dateTo)) {
    return emptyResult({ invalidDateRange: true, totalCount });
  }

  const useSnapshotDiff = scope === 'sinceLastExport' && isValidExportSnapshot(lastExportSnapshot);
  const byMalId = new Map();
  const skippedItems = [];
  let matchedCount = 0;
  let excludedByFilterCount = 0;

  for (const [entryKey, anime] of allEntries) {
    if (!useSnapshotDiff && !matchesExportDateFilter(anime, { scope, sinceIso, dateFrom, dateTo })) {
      excludedByFilterCount += 1;
      continue;
    }

    const { malId, reason } = resolveExportableMalIdInfo(anime);
    if (!malId) {
      if (useSnapshotDiff && !matchesExportDateFilter(anime, { scope, sinceIso })) {
        excludedByFilterCount += 1;
        continue;
      }
      matchedCount += 1;
      const title = getPreferredAnimeTitle(anime, titleLanguage, anime.title || 'Unknown Title');
      skippedItems.push({
        entryKey,
        title,
        anilistId: toPositiveInt(anime.anilistId),
        reason,
      });
      continue;
    }

    if (!useSnapshotDiff) {
      matchedCount += 1;
    }
    const existing = byMalId.get(malId);
    byMalId.set(malId, existing ? pickPreferredEntry(existing, anime) : anime);
  }

  const normalizedRounding = normalizeMalScoreRounding(scoreRounding);

  const items = [...byMalId.entries()]
    .reduce((acc, [malId, anime]) => {
      const userStatus = calculateUserStatus(anime);
      const malStatus = STATUS_TO_MAL[userStatus] || 'Plan to Watch';
      const totalEpisodes = Math.max(0, Math.trunc(getAnimeTotalEpisodes(anime) || 0));
      const watchedEpisodes = resolveWatchedEpisodeCount(anime, totalEpisodes, userStatus);
      const startDate = resolveStartDate(anime);
      const finishDate = resolveFinishDate(anime, userStatus);
      const { rawScore, exportedScore } = resolveMalScore(anime, normalizedRounding);
      const title = getPreferredAnimeTitle(anime, titleLanguage, anime.title || 'Unknown Title');
      const seriesType = resolveSeriesType(anime);
      const comments = typeof anime.seriesReview === 'string' ? anime.seriesReview.trim() : '';
      const timestamps = getAnimeActivityTimestamps(anime);
      const lastActivityMs = timestamps.length > 0 ? timestamps[timestamps.length - 1] : null;

      const item = {
        malId,
        title,
        userStatus,
        malStatus,
        seriesType,
        totalEpisodes,
        watchedEpisodes,
        rawScore,
        exportedScore,
        startDate,
        finishDate,
        hasReview: Boolean(comments),
        comments,
        lastActivityMs,
      };

      if (useSnapshotDiff) {
        const key = String(malId);
        if (
          Object.hasOwn(lastExportSnapshot, key) &&
          lastExportSnapshot[key] === buildMalExportItemFingerprint(item)
        ) {
          excludedByFilterCount += 1;
          return acc;
        }
        matchedCount += 1;
      }

      if (userStatus === 'WATCHING') counts.watching += 1;
      else if (userStatus === 'COMPLETED') counts.completed += 1;
      else if (userStatus === 'PAUSED') counts.onhold += 1;
      else if (userStatus === 'DROPPED') counts.dropped += 1;
      else counts.plantowatch += 1;

      acc.push(item);
      return acc;
    }, [])
    .sort(
      (a, b) =>
        (b.lastActivityMs ?? -1) - (a.lastActivityMs ?? -1) ||
        a.title.localeCompare(b.title) ||
        a.malId - b.malId,
    );

  skippedItems.sort((a, b) => a.title.localeCompare(b.title));

  return {
    invalidDateRange: false,
    totalCount,
    matchedCount,
    exportedCount: items.length,
    skippedCount: skippedItems.length,
    excludedByFilterCount,
    items,
    skippedItems,
    skippedTitles: skippedItems.map((entry) => entry.title),
    counts,
  };
}

export function applyConfirmedMalIdsToMyAnimes(prevMyAnimes, resolvedMap) {
  if (
    !prevMyAnimes ||
    typeof prevMyAnimes !== 'object' ||
    Array.isArray(prevMyAnimes) ||
    !(resolvedMap instanceof Map) ||
    resolvedMap.size === 0
  ) {
    return {
      nextMyAnimes: prevMyAnimes,
      resolvedCount: 0,
      stillMissingCount: 0,
      changed: false,
    };
  }

  let changed = false;
  let resolvedCount = 0;
  let stillMissingCount = 0;
  const next = { ...prevMyAnimes };

  for (const [entryKey, anime] of Object.entries(prevMyAnimes)) {
    if (!anime || typeof anime !== 'object' || Array.isArray(anime)) continue;
    const aniId = toPositiveInt(anime.anilistId);
    if (!aniId || !resolvedMap.has(aniId)) continue;

    const nextConfirmed = toPositiveInt(resolvedMap.get(aniId)) ?? null;
    if (nextConfirmed) {
      resolvedCount += 1;
    } else {
      stillMissingCount += 1;
    }

    if (!Object.hasOwn(anime, 'confirmedMalId') || anime.confirmedMalId !== nextConfirmed) {
      next[entryKey] = {
        ...anime,
        confirmedMalId: nextConfirmed,
      };
      changed = true;
    }
  }

  return {
    nextMyAnimes: changed ? next : prevMyAnimes,
    resolvedCount,
    stillMissingCount,
    changed,
  };
}

export function serializeMalExportXml(plan) {
  if (!plan || plan.invalidDateRange || !Array.isArray(plan.items) || plan.items.length === 0) {
    return '';
  }

  const { items, counts } = plan;
  const animeBlocks = items.map((item) => [
    '  <anime>',
    `    <series_animedb_id>${item.malId}</series_animedb_id>`,
    `    <series_title>${wrapCdata(item.title)}</series_title>`,
    `    <series_type>${escapeXmlText(item.seriesType)}</series_type>`,
    `    <series_episodes>${item.totalEpisodes}</series_episodes>`,
    '    <my_id>0</my_id>',
    `    <my_watched_episodes>${item.watchedEpisodes}</my_watched_episodes>`,
    `    <my_start_date>${item.startDate}</my_start_date>`,
    `    <my_finish_date>${item.finishDate}</my_finish_date>`,
    '    <my_rated></my_rated>',
    `    <my_score>${item.exportedScore}</my_score>`,
    '    <my_storage></my_storage>',
    '    <my_storage_value>0.00</my_storage_value>',
    `    <my_status>${escapeXmlText(item.malStatus)}</my_status>`,
    `    <my_comments>${wrapCdata(item.comments)}</my_comments>`,
    '    <my_times_watched>0</my_times_watched>',
    '    <my_rewatch_value></my_rewatch_value>',
    '    <my_priority>LOW</my_priority>',
    '    <my_tags><![CDATA[]]></my_tags>',
    '    <my_rewatching>0</my_rewatching>',
    '    <my_rewatching_ep>0</my_rewatching_ep>',
    '    <my_discuss>1</my_discuss>',
    '    <my_sns>default</my_sns>',
    '    <update_on_import>1</update_on_import>',
    '  </anime>',
  ].join('\n'));

  return [
    '<?xml version="1.0" encoding="UTF-8" ?>',
    '<myanimelist>',
    '  <myinfo>',
    '    <user_id>0</user_id>',
    '    <user_name></user_name>',
    '    <user_export_type>1</user_export_type>',
    `    <user_total_anime>${items.length}</user_total_anime>`,
    `    <user_total_watching>${counts.watching}</user_total_watching>`,
    `    <user_total_completed>${counts.completed}</user_total_completed>`,
    `    <user_total_onhold>${counts.onhold}</user_total_onhold>`,
    `    <user_total_dropped>${counts.dropped}</user_total_dropped>`,
    `    <user_total_plantowatch>${counts.plantowatch}</user_total_plantowatch>`,
    '  </myinfo>',
    '',
    animeBlocks.join('\n\n'),
    '</myanimelist>',
    '',
  ].join('\n');
}

export function buildMalExportXml(myAnimes, options = {}) {
  const plan = buildMalExportPlan(myAnimes, options);
  const xml = serializeMalExportXml(plan);
  return {
    xml,
    ...plan,
  };
}
