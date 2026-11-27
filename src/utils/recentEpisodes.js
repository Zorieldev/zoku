import { getReleasedEpisodeCount, getAnimeTotalEpisodes } from "./airingStatus";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const RECENT_MS = 14 * DAY_MS;

function parseDateParts(value) {
  if (!value) return null;

  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  }

  if (typeof value === "number") {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  }

  if (value.from) {
    return parseDateParts(value.from);
  }

  if (value.airedAt || value.airingAt) {
    return parseDateParts(value.airedAt || value.airingAt);
  }

  const year = Number(value.year);
  if (!Number.isFinite(year) || year <= 0) return null;
  const month = Math.max(Number(value.month || 1) - 1, 0);
  const day = Math.max(Number(value.day || 1), 1);
  
  // Interpretar en la zona horaria estándar de Japón (UTC+9)
  const utcMs = Date.UTC(year, month, day, 0, 0, 0);
  const jstMs = utcMs - 9 * 60 * 60 * 1000;
  const parsed = new Date(jstMs);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

function parseCalendarDateAsLocalNoon(value) {
  if (!value) return null;

  if (typeof value === "string") {
    const dateOnlyMatch = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!dateOnlyMatch) return parseDateParts(value);

    const parsed = new Date(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]), 12);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  }

  const year = Number(value.year);
  if (!Number.isFinite(year) || year <= 0) return null;
  const month = Math.max(Number(value.month || 1) - 1, 0);
  const day = Math.max(Number(value.day || 1), 1);
  const parsed = new Date(year, month, day, 12);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

function buildWeeklyOccurrences(releasedEpisodeCount, lastReleaseMs, isEstimated = true) {
  const occurrences = [];
  for (let offset = 0; offset < releasedEpisodeCount; offset += 1) {
    occurrences.push({
      ep: releasedEpisodeCount - offset,
      airedAt: lastReleaseMs - offset * WEEK_MS,
      isEstimated,
    });
  }
  return occurrences;
}

function getNextAiringSchedule(anime) {
  const nextAiring = anime?.nextAiringEpisode;
  const episode = Number(nextAiring?.episode);
  const airingAtMs = Number(nextAiring?.airingAt || 0) * 1000;

  if (!Number.isFinite(episode) || episode <= 0 || !Number.isFinite(airingAtMs) || airingAtMs <= 0) {
    return null;
  }

  return { episode, airingAtMs };
}

function addScheduledDateRange(dates, anchorEpisode, anchorAiringAtMs, fromEpisode, toEpisode, nowMs) {
  let changed = false;

  for (let ep = fromEpisode; ep <= toEpisode; ep += 1) {
    if (dates[ep]) continue;

    const projectedMs = anchorAiringAtMs + (ep - anchorEpisode) * WEEK_MS;
    if (projectedMs > nowMs) continue;

    dates[ep] = projectedMs;
    changed = true;
  }

  return changed;
}

function getAiringScheduleOccurrences(anime, releasedEpisodeCount) {
  const occurrencesByEpisode = new Map();

  (anime?.airingSchedule || []).forEach((entry) => {
    const ep = Number(entry?.episode ?? entry?.ep);
    const airedAt = Number(entry?.airedAt);
    if (ep > 0 && ep <= releasedEpisodeCount && Number.isFinite(airedAt) && airedAt > 0) {
      occurrencesByEpisode.set(ep, { ep, airedAt, isEstimated: false });
    }
  });

  (anime?.episodeList || []).forEach((episode) => {
    const ep = Number(episode?.mal_id || episode?.episode || episode?.number);
    if (!ep || ep > releasedEpisodeCount || occurrencesByEpisode.has(ep)) return;

    const airedDate = parseDateParts(episode?.airedAt || episode?.airingAt || episode?.aired);
    if (airedDate) {
      occurrencesByEpisode.set(ep, { ep, airedAt: airedDate.getTime(), isEstimated: false });
    }
  });

  return Array.from(occurrencesByEpisode.values());
}

function addAiringScheduleDates(dates, currentAnime, currentReleasedCount, nowMs) {
  let changed = false;

  getAiringScheduleOccurrences(currentAnime, currentReleasedCount).forEach(({ ep, airedAt }) => {
    if (airedAt > nowMs) return;

    const existing = Number(dates[ep]);
    if (Number.isFinite(existing) && existing > 0 && existing <= nowMs) return;

    dates[ep] = airedAt;
    changed = true;
  });

  return changed;
}

/**
 * Compara el released count anterior vs el actual y registra las fechas
 * de los episodios nuevos. Solo registra episodios que NO estaban antes.
 *
 * @returns {Object} episodeAirDates actualizado (o el original si no hay cambios)
 */
export function detectNewEpisodeAirDates(previousAnime, currentAnime, nowMs = Date.now()) {
  const existingDates = previousAnime?.episodeAirDates || {};
  const dates = { ...existingDates };
  let changed = false;

  // Si la API reprogramó un episodio hacia el futuro (atraso), purgar fechas falsas
  // grabadas prematuramente para ese episodio o posteriores que aún no se emitieron.
  const currentSchedule = getNextAiringSchedule(currentAnime);
  if (currentSchedule && currentSchedule.airingAtMs > nowMs) {
    const confirmedAiredEps = new Set(
      (Array.isArray(currentAnime?.airingSchedule) ? currentAnime.airingSchedule : [])
        .filter((entry) => {
          const airedAt = Number(entry?.airedAt);
          return Number.isFinite(airedAt) && airedAt > 0 && airedAt <= nowMs;
        })
        .map((entry) => Number(entry?.episode ?? entry?.ep))
        .filter((ep) => Number.isFinite(ep) && ep > 0),
    );

    for (const key of Object.keys(dates)) {
      const epNum = Number(key);
      if (Number.isFinite(epNum) && epNum >= currentSchedule.episode && !confirmedAiredEps.has(epNum)) {
        delete dates[key];
        changed = true;
      }
    }
  }

  const currentReleasedCount = getReleasedEpisodeCount(currentAnime, nowMs);
  const highestRecordedEpisode = Math.max(...Object.keys(dates).map(Number), 0);

  if (currentReleasedCount <= 0) {
    return changed ? dates : existingDates;
  }

  changed = addAiringScheduleDates(dates, currentAnime, currentReleasedCount, nowMs) || changed;

  if (currentReleasedCount <= highestRecordedEpisode) {
    return changed ? dates : existingDates;
  }

  const isFinished = currentAnime?.status === "Finalizado" || currentAnime?.status === "Finished";
  
  if (isFinished) {
    const endDate = parseCalendarDateAsLocalNoon(currentAnime?.endDate);
    const hasValidEndDate = endDate && endDate.getTime() <= nowMs;

    if (hasValidEndDate) {
      const endTs = endDate.getTime();
      for (let ep = currentReleasedCount; ep > highestRecordedEpisode; ep--) {
        if (!dates[ep]) {
          const offset = currentReleasedCount - ep;
          dates[ep] = endTs - offset * WEEK_MS;
          changed = true;
        }
      }
    } else if (highestRecordedEpisode > 0) {
      const anchorEp = highestRecordedEpisode;
      const anchorTs = dates[anchorEp];
      for (let ep = anchorEp + 1; ep <= currentReleasedCount; ep++) {
        if (!dates[ep]) {
          dates[ep] = anchorTs + (ep - anchorEp) * WEEK_MS;
          changed = true;
        }
      }
    }
  }

  if (!changed) {
    const previousSchedule = getNextAiringSchedule(previousAnime);
    if (
      previousSchedule &&
      previousSchedule.episode <= currentReleasedCount &&
      previousSchedule.airingAtMs <= nowMs
    ) {
      const fromEpisode = Math.max(previousSchedule.episode, highestRecordedEpisode + 1);
      changed =
        addScheduledDateRange(
          dates,
          previousSchedule.episode,
          previousSchedule.airingAtMs,
          fromEpisode,
          currentReleasedCount,
          nowMs,
        ) || changed;
    }
  }

  if (!changed) {
    const currentSchedule = getNextAiringSchedule(currentAnime);
    if (highestRecordedEpisode > 0 && currentSchedule) {
      changed =
        addScheduledDateRange(
          dates,
          currentSchedule.episode,
          currentSchedule.airingAtMs,
          highestRecordedEpisode + 1,
          currentReleasedCount,
          nowMs,
        ) || changed;
    }
  }

  if (
    !changed &&
    !isFinished &&
    highestRecordedEpisode > 0 &&
    currentReleasedCount === highestRecordedEpisode + 1 &&
    !dates[currentReleasedCount]
  ) {
    dates[currentReleasedCount] = nowMs;
    changed = true;
  }

  return changed ? dates : existingDates;
}

export function buildRecentEpisodeOccurrences(anime, nowMs = Date.now(), options = {}) {
  const apiReleasedCount = getReleasedEpisodeCount(anime, nowMs);
  const overrideCount = Number(options.overrideReleasedCount) || 0;
  const releasedEpisodeCount = overrideCount > apiReleasedCount ? overrideCount : apiReleasedCount;
  if (!releasedEpisodeCount) return [];

  const cutoffMs = nowMs - RECENT_MS;
  const filterRange = (entry) => entry.airedAt >= cutoffMs && entry.airedAt <= nowMs;

  // 1. Prioridad máxima: fechas registradas (episodeAirDates)
  const airDates = anime?.episodeAirDates || {};
  const recordedOccurrences = Object.entries(airDates)
    .map(([epStr, timestamp]) => ({
      ep: Number(epStr),
      airedAt: Number(timestamp),
      isEstimated: false,
    }))
    .filter((entry) => entry.ep > 0 && entry.ep <= releasedEpisodeCount && Number.isFinite(entry.airedAt))
    .filter(filterRange);

  if (recordedOccurrences.length > 0) {
    // Si tenemos fechas registradas para TODOS los episodios recientes, usarlas directamente.
    // Si faltan algunos (episodios antiguos sin registro), complementar con cálculo.
    const recordedEps = new Set(recordedOccurrences.map((o) => o.ep));
    const missingOccurrences = buildFallbackOccurrences(anime, releasedEpisodeCount, nowMs)
      .filter((entry) => !recordedEps.has(entry.ep))
      .filter(filterRange);

    return [...recordedOccurrences, ...missingOccurrences].sort((first, second) => {
      if (second.airedAt !== first.airedAt) return second.airedAt - first.airedAt;
      return second.ep - first.ep;
    });
  }

  // 2. Fallback: cálculo estimado (para animes sin episodeAirDates registrados)
  return buildFallbackOccurrences(anime, releasedEpisodeCount, nowMs)
    .filter(filterRange)
    .sort((first, second) => {
      if (second.airedAt !== first.airedAt) return second.airedAt - first.airedAt;
      return second.ep - first.ep;
    });
}

/**
 * Cálculo estimado de fechas de episodios (fallback cuando no hay episodeAirDates).
 * Usa nextAiringEpisode.airingAt y calcula hacia atrás.
 */
function buildFallbackOccurrences(anime, releasedEpisodeCount, nowMs) {
  // Fechas explícitas del episodeList
  const explicitOccurrences = getAiringScheduleOccurrences(anime, releasedEpisodeCount);

  if (explicitOccurrences.length > 0) {
    const first = explicitOccurrences.reduce((min, cur) => (cur.ep < min.ep ? cur : min), explicitOccurrences[0]);
    const startDate = parseDateParts(anime?.startDate || anime?.aired?.from);

    if (
      startDate &&
      first.ep > 1 &&
      first.airedAt >= startDate.getTime() &&
      first.airedAt - startDate.getTime() < DAY_MS
    ) {
      const existingEps = new Set(explicitOccurrences.map((occ) => occ.ep));
      const additions = [];
      for (let ep = 1; ep < first.ep; ep += 1) {
        if (!existingEps.has(ep)) {
          additions.push({ ep, airedAt: first.airedAt, isEstimated: true });
        }
      }
      return [...explicitOccurrences, ...additions];
    }

    return explicitOccurrences;
  }

  // Cálculo hacia atrás desde nextAiringEpisode
  const nextSchedule = getNextAiringSchedule(anime);
  if (nextSchedule) {
    const weeksBetween = nextSchedule.episode - releasedEpisodeCount;
    let lastReleaseMs = nextSchedule.airingAtMs - weeksBetween * WEEK_MS;

    if (lastReleaseMs > nowMs) {
      const weeksToPast = Math.ceil((lastReleaseMs - nowMs) / WEEK_MS);
      lastReleaseMs -= Math.max(1, weeksToPast) * WEEK_MS;
    }

    return buildWeeklyOccurrences(releasedEpisodeCount, lastReleaseMs, true);
  }

  // Fallback: endDate como final de emisión semanal
  const endDate = parseCalendarDateAsLocalNoon(anime?.endDate);
  if (endDate) {
    return buildWeeklyOccurrences(releasedEpisodeCount, endDate.getTime(), true);
  }

  // Fallback: startDate como batch premiere
  const startDate = parseDateParts(anime?.startDate || anime?.aired?.from);
  if (startDate) {
    return Array.from({ length: releasedEpisodeCount }, (_, i) => ({
      ep: i + 1,
      airedAt: startDate.getTime(),
      isEstimated: true,
    }));
  }

  return [];
}

function normalizeAiringStatusText(status) {
  return String(status || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function isFinishedAiringStatus(status) {
  return status.includes("finished") || status.includes("finalizado");
}

function isAiringLikeStatusText(status) {
  return status.includes("airing") || status.includes("releasing") || status.includes("emision");
}

function getNextAiringEpisodeNumber(anime) {
  const episode = Number.parseInt(anime?.nextAiringEpisode?.episode, 10);
  return Number.isFinite(episode) && episode > 0 ? episode : 0;
}

function getBestAiringMetadataSource(apiAnime, storedAnime, nowMs) {
  if (!storedAnime) return apiAnime;

  const apiReleased = getReleasedEpisodeCount(apiAnime, nowMs);
  const storedReleased = getReleasedEpisodeCount(storedAnime, nowMs);

  if (storedReleased > apiReleased) return storedAnime;
  if (apiReleased > storedReleased) return apiAnime;

  const apiNextEpisode = getNextAiringEpisodeNumber(apiAnime);
  const storedNextEpisode = getNextAiringEpisodeNumber(storedAnime);
  if (storedNextEpisode > apiNextEpisode) return storedAnime;

  return apiAnime;
}

/**
 * Fusiona la metadata de emisión entrante (API AniList) con el registro persistido
 * en biblioteca, priorizando siempre la fuente con episodios emitidos más recientes.
 */
export function mergeAiringMetadata(apiAnime, storedAnime, nowMs = Date.now()) {
  if (!storedAnime) return apiAnime;
  if (!apiAnime) return storedAnime;

  const source = getBestAiringMetadataSource(apiAnime, storedAnime, nowMs);
  const merged = { ...(source === storedAnime ? apiAnime : storedAnime), ...source };

  const apiStatus = normalizeAiringStatusText(apiAnime?.status);
  const storedStatus = normalizeAiringStatusText(storedAnime?.status);
  const isFinished = isFinishedAiringStatus(apiStatus) || isFinishedAiringStatus(storedStatus);

  if (isFinished) {
    merged.status = isFinishedAiringStatus(storedStatus) ? storedAnime.status : apiAnime.status;
  }

  const apiTotal = getAnimeTotalEpisodes(apiAnime);
  const storedTotal = getAnimeTotalEpisodes(storedAnime);
  const validTotal = Math.max(
    Number.isFinite(apiTotal) && apiTotal > 0 ? apiTotal : 0,
    Number.isFinite(storedTotal) && storedTotal > 0 ? storedTotal : 0,
  );

  if (validTotal > 0) {
    merged.totalEpisodes = validTotal;
    if (!merged.episodes || merged.episodes <= 0) {
      merged.episodes = validTotal;
    }
  }

  if (storedAnime?.episodeAirDates || apiAnime?.episodeAirDates) {
    merged.episodeAirDates = {
      ...(apiAnime?.episodeAirDates || {}),
      ...(storedAnime?.episodeAirDates || {}),
    };
  }

  return merged;
}

/**
 * Resuelve la entrada de horario semanal para un anime en base a su nextAiringEpisode
 * y sus ocurrencias recientes.
 */
export function resolveAnimeScheduleEntry(anime, recentOccurrences = [], nowMs = Date.now()) {
  if (!anime) return null;

  const latestRecent = recentOccurrences[0] || null;
  const normalizedStatus = normalizeAiringStatusText(anime?.status);
  const nextAiring = anime.nextAiringEpisode;
  const totalEpisodeCount = getAnimeTotalEpisodes(anime);

  if (latestRecent && latestRecent.airedAt <= nowMs && nowMs - latestRecent.airedAt < DAY_MS) {
    return {
      anime,
      nextEp: latestRecent.ep,
      airingAt: latestRecent.airedAt,
      status: "aired_recently",
    };
  }

  if (!nextAiring) {
    if (latestRecent && isFinishedAiringStatus(normalizedStatus)) {
      if (nowMs - latestRecent.airedAt > WEEK_MS) return null;
      return {
        anime,
        nextEp: latestRecent.ep,
        airingAt: latestRecent.airedAt,
        status: "finished",
      };
    }

    if (totalEpisodeCount > 0 && latestRecent && latestRecent.ep >= totalEpisodeCount) {
      if (nowMs - latestRecent.airedAt > WEEK_MS) return null;
      return {
        anime,
        nextEp: latestRecent.ep,
        airingAt: latestRecent.airedAt,
        status: "finished",
      };
    }

    if (latestRecent && isAiringLikeStatusText(normalizedStatus)) {
      if (nowMs - latestRecent.airedAt > WEEK_MS) return null;
      return {
        anime,
        nextEp: latestRecent.ep,
        airingAt: latestRecent.airedAt,
        status: "hiatus_or_unknown",
      };
    }

    return null;
  }

  const airingAtMs = Number(nextAiring.airingAt || 0) * 1000;
  if (!Number.isFinite(airingAtMs) || airingAtMs <= 0) return null;
  const nextEpisodeNumber = Number(nextAiring.episode || 0);
  const previousAiringAtMs = airingAtMs - WEEK_MS;
  const previousEpisode = Math.max(nextEpisodeNumber - 1, 0);

  let effectivePreviousAiringAtMs = previousAiringAtMs;

  if (recentOccurrences.length > 0 && previousEpisode > 0) {
    const matchingOccurrence = recentOccurrences.find((o) => o.ep === previousEpisode);
    if (matchingOccurrence) {
      effectivePreviousAiringAtMs = matchingOccurrence.airedAt;
    }
  }

  if (
    previousEpisode > 0 &&
    effectivePreviousAiringAtMs <= nowMs &&
    nowMs - effectivePreviousAiringAtMs < DAY_MS
  ) {
    return {
      anime,
      nextEp: previousEpisode,
      airingAt: effectivePreviousAiringAtMs,
      status: "aired_recently",
    };
  }

  if (airingAtMs > nowMs) {
    return {
      anime,
      nextEp: nextEpisodeNumber,
      airingAt: airingAtMs,
      status: "upcoming",
    };
  }

  if (nowMs - airingAtMs < DAY_MS) {
    return {
      anime,
      nextEp: nextEpisodeNumber,
      airingAt: airingAtMs,
      status: "aired_recently",
    };
  }

  if (
    isFinishedAiringStatus(normalizedStatus) ||
    (totalEpisodeCount > 0 && nextEpisodeNumber > totalEpisodeCount)
  ) {
    if (!latestRecent || nowMs - latestRecent.airedAt > WEEK_MS) return null;
    return {
      anime,
      nextEp: latestRecent.ep,
      airingAt: latestRecent.airedAt,
      status: "finished",
    };
  }

  if (!isAiringLikeStatusText(normalizedStatus) && !latestRecent) {
    return null;
  }

  return {
    anime,
    nextEp: nextEpisodeNumber + 1,
    airingAt: airingAtMs + WEEK_MS,
    status: "upcoming",
  };
}

