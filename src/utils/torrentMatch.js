import { extractEpisodeNumber } from "./fileParsing";
import {
  buildTorrentMatchCandidates,
  extractBaseTitle,
  extractSeasonNumber,
  generateSeasonTitleVariants,
  superNormalize,
} from "./titleIdentity";

function jaro(s1, s2) {
  if (s1 === s2) return 1;
  if (!s1.length || !s2.length) return 0;

  const matchWindow = Math.max(Math.floor(Math.max(s1.length, s2.length) / 2) - 1, 0);
  const s1Matches = new Array(s1.length).fill(false);
  const s2Matches = new Array(s2.length).fill(false);

  let matches = 0;
  let transpositions = 0;

  for (let i = 0; i < s1.length; i += 1) {
    const start = Math.max(0, i - matchWindow);
    const end = Math.min(i + matchWindow + 1, s2.length);

    for (let j = start; j < end; j += 1) {
      if (s2Matches[j] || s1[i] !== s2[j]) continue;
      s1Matches[i] = true;
      s2Matches[j] = true;
      matches += 1;
      break;
    }
  }

  if (matches === 0) return 0;

  let k = 0;
  for (let i = 0; i < s1.length; i += 1) {
    if (!s1Matches[i]) continue;
    while (!s2Matches[k]) k += 1;
    if (s1[i] !== s2[k]) transpositions += 1;
    k += 1;
  }

  return (matches / s1.length + matches / s2.length + (matches - transpositions / 2) / matches) / 3;
}

function jaroWinkler(s1, s2, prefixScale = 0.1) {
  const jaroScore = jaro(s1, s2);

  let prefix = 0;
  const maxPrefix = Math.min(s1.length, s2.length, 4);
  for (let i = 0; i < maxPrefix; i += 1) {
    if (s1[i] === s2[i]) prefix += 1;
    else break;
  }

  return jaroScore + prefix * prefixScale * (1 - jaroScore);
}

function toUniqueTitles(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function buildTitleVariants(value) {
  // Los candidatos llegan de fuentes externas (scraping, sinónimos, alias del usuario):
  // normaliza aquí en un único embudo para evitar tipos no-string en consumidores.
  const title = typeof value === "number" ? String(value) : value;
  if (typeof title !== "string" || !title.trim()) return [];
  const baseTitle = extractBaseTitle(title);
  const seasonVariants = generateSeasonTitleVariants(title);
  return toUniqueTitles([title, baseTitle, ...seasonVariants]);
}

function getWords(value) {
  return String(value || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2);
}

const MATCH_SCORE_THRESHOLD = 0.75;

function getExpectedAnimeSeason(titles = []) {
  for (const title of titles) {
    const season = extractSeasonNumber(title, { allowTrailingNumber: true });
    if (Number.isFinite(season) && season >= 2) {
      return season;
    }
  }
  return 1;
}

function prepareMatching(resolvedCandidates) {
  const titlesToMatch = toUniqueTitles(
    resolvedCandidates.flatMap((value) => buildTitleVariants(value)),
  );
  return {
    titlesToMatch,
    expectedSeason: getExpectedAnimeSeason(titlesToMatch),
    candidates: titlesToMatch.map((title) => ({
      lowerTitle: title.toLowerCase(),
      words: getWords(title),
      normalized: superNormalize(extractBaseTitle(title) || title),
    })),
  };
}

function scoreTorrent(item, matching) {
  const itemSeason = extractSeasonNumber(item.title) ?? 1;
  if (itemSeason !== matching.expectedSeason) return null;

  const cleanTitle = extractBaseTitle(item.title);
  if (!cleanTitle) return null;

  const lowerTitle = cleanTitle.toLowerCase();
  const torrentWords = getWords(cleanTitle);
  let score = 0;
  let normAnime = "";

  matching.candidates.forEach((candidate) => {
    const jw = jaroWinkler(lowerTitle, candidate.lowerTitle);
    let wordScore = 0;
    if (torrentWords.length > 0 && candidate.words.length > 0) {
      const shared = candidate.words.filter((word) => torrentWords.includes(word)).length;
      wordScore = shared / Math.max(candidate.words.length, torrentWords.length);
    }

    const compositeScore = Math.max(jw, wordScore);
    if (compositeScore > score) {
      score = compositeScore;
      normAnime = candidate.normalized;
    }
  });

  const normTorrent = superNormalize(cleanTitle);
  if (normAnime.length > 5) {
    const contains = normTorrent.includes(normAnime) || normAnime.includes(normTorrent);
    if (!contains && score < 0.95) score *= 0.8;
  }

  return score < MATCH_SCORE_THRESHOLD ? null : { item, score };
}

export function findTorrentMatchesForEpisodes(episodes, torrentItems, resolvedCandidates) {
  const matchesByEpisode = new Map();
  episodes.forEach((episode) => {
    if (Number.isFinite(episode)) matchesByEpisode.set(episode, []);
  });
  if (!matchesByEpisode.size || !torrentItems?.length || !resolvedCandidates?.length) {
    return matchesByEpisode;
  }

  const matching = prepareMatching(resolvedCandidates);
  if (matching.titlesToMatch.length === 0) return matchesByEpisode;

  torrentItems.forEach((item) => {
    const episode = extractEpisodeNumber(item.title, matching.titlesToMatch);
    const matches = matchesByEpisode.get(episode);
    if (!matches) return;
    const match = scoreTorrent(item, matching);
    if (match) matches.push(match);
  });

  matchesByEpisode.forEach((matches, episode) => {
    matchesByEpisode.set(episode, matches.sort((a, b) => b.score - a.score).map(({ item }) => item));
  });
  return matchesByEpisode;
}

export function findTorrentMatches(
  animeTitleRomaji,
  animeTitleEnglish,
  episodeNumber,
  torrentItems,
  torrentAlias = null,
  torrentSearchTerm = null,
  torrentTitle = null,
  synonyms = [],
) {
  if (!torrentItems?.length || !Number.isFinite(episodeNumber)) return [];

  const candidates = buildTorrentMatchCandidates({
    torrentSearchTerm,
    torrentAlias,
    torrentTitle,
    animeTitleRomaji,
    animeTitleEnglish,
    synonyms,
  });
  return findTorrentMatchesPrecomputed(episodeNumber, torrentItems, candidates);
}

export function findTorrentMatchesPrecomputed(episodeNumber, filteredTorrents, resolvedCandidates) {
  return findTorrentMatchesForEpisodes([episodeNumber], filteredTorrents, resolvedCandidates).get(episodeNumber) || [];
}
