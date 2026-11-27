import { extractEpisodeNumber } from "./fileParsing";

function getDetectedEpisodeNumber(file) {
  if (Number.isFinite(file?.episodeNumber)) return file.episodeNumber;
  return extractEpisodeNumber(file?.name, []);
}

function buildSequentialEpisodes(start, total) {
  return Array.from({ length: Math.max(total, 0) }, (_, index) => start + index);
}

export function buildVisibleEpisodeNumbers({ apiTotal = 0, files = [] } = {}) {
  const normalizedApiTotal = Number.isFinite(Number(apiTotal)) ? Math.max(Number(apiTotal), 0) : 0;
  const localEpisodeNumbers = Array.from(
    new Set(
      (files || [])
        .map(getDetectedEpisodeNumber)
        .filter((episodeNumber) => Number.isFinite(episodeNumber) && episodeNumber >= 0),
    ),
  ).sort((first, second) => first - second);

  const hasEpisodeZero = localEpisodeNumbers.includes(0);
  const localMaxEpisode = localEpisodeNumbers.length > 0 ? Math.max(...localEpisodeNumbers) : 0;
  if (hasEpisodeZero && normalizedApiTotal > 0) {
    const localCountMatchesApi = localEpisodeNumbers.length === normalizedApiTotal;
    const localRangeMatchesZeroBasedApi = localMaxEpisode === normalizedApiTotal - 1;

    if (localCountMatchesApi && localRangeMatchesZeroBasedApi) {
      return buildSequentialEpisodes(0, normalizedApiTotal);
    }
  }

  const standardEpisodes = buildSequentialEpisodes(1, normalizedApiTotal || (localEpisodeNumbers.length === 0 ? 1 : 0));
  const visibleEpisodes = hasEpisodeZero ? [0, ...standardEpisodes] : standardEpisodes;
  const knownEpisodes = new Set(visibleEpisodes);
  localEpisodeNumbers.forEach((episodeNumber) => {
    if (!knownEpisodes.has(episodeNumber)) visibleEpisodes.push(episodeNumber);
  });
  return visibleEpisodes;
}

export function buildEpisodeFileMap({ episodes = [], files = [], mainAnime = null, folderName = "" }) {
  const episodeFileMap = new Map();
  episodes.forEach((epNum) => episodeFileMap.set(epNum, []));
  if (episodes.length === 0 || files.length === 0) return episodeFileMap;

  const titles = [mainAnime?.title, mainAnime?.title_english, ...(mainAnime?.synonyms || []), folderName];
  files.forEach((file) => {
    const detectedEpisode = file.episodeNumber ?? extractEpisodeNumber(file.name, titles);
    const epNum = detectedEpisode === null && episodes.length === 1 ? 1 : detectedEpisode;
    // Map considera NaN igual a NaN; los lookups mantienen comparación por valor numérico finito.
    if (epNum === null || Number.isNaN(epNum)) return;
    episodeFileMap.get(epNum)?.push(file);
  });

  return episodeFileMap;
}
