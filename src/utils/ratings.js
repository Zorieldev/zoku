const VALID_SENTIMENTS = new Set(['positive', 'mixed', 'negative']);

export const DEFAULT_DIARY_CRITERIA = [
  { id: 'story', name: 'Historia' },
  { id: 'animation', name: 'Animación' },
  { id: 'pacing', name: 'Dirección' },
  { id: 'characters', name: 'Personajes' },
  { id: 'soundtrack', name: 'Banda sonora' },
];

const RECOMMENDED_DIARY_CRITERIA_EN = [
  { id: 'story', name: 'Story' },
  { id: 'animation', name: 'Animation' },
  { id: 'pacing', name: 'Direction' },
  { id: 'characters', name: 'Characters' },
  { id: 'soundtrack', name: 'Soundtrack' },
];

export function getRecommendedDiaryCriteria(lang = 'es') {
  const source = lang === 'en' ? RECOMMENDED_DIARY_CRITERIA_EN : DEFAULT_DIARY_CRITERIA;
  return source.map((criterion) => ({ ...criterion }));
}

export const DEFAULT_DIARY_CONFIG = {
  mode: 'criteria', // "criteria" | "simple"
  ratingStep: 0.5,
  criteria: DEFAULT_DIARY_CRITERIA,
};

export function normalizeRatingScore(value) {
  if (value === null || value === undefined || value === '') return null;
  const score = Number(value);
  if (!Number.isFinite(score) || score <= 0 || score > 10) return null;
  return Math.round(score * 10) / 10;
}

export const normalizeRatingStep = (value) => [0.1, 0.5, 1].includes(value) ? value : 0.5;
export const ratingFromRatio = (ratio, step) => Math.round(Math.max(0, Math.min(10, Math.round(ratio * 10 / normalizeRatingStep(step)) * normalizeRatingStep(step))) * 10) / 10;
export function incrementRating(value, direction, step) {
  const ticks = normalizeRatingStep(step) * 10;
  const current = Math.round((value ?? 0) * 10);
  const next = direction > 0 ? (Math.floor(current / ticks) + 1) * ticks : (Math.ceil(current / ticks) - 1) * ticks;
  return Math.max(0, Math.min(100, next)) / 10;
}

// Los metadatos opcionales son aditivos: nunca recalculan puntuaciones previas al leer.
export function ratingMetadata(value = {}, infer = false) {
  const metadata = {};
  const average = calculateCriteriaAverage(value.criteria);
  const score = effectiveEntryScore(value);
  const mode = ['criteria', 'simple'].includes(value.evaluationMode) ? value.evaluationMode
    : infer ? (average !== null && (score === null || average === score) ? 'criteria' : score !== null ? 'simple' : undefined) : undefined;
  if (mode) metadata.evaluationMode = mode;
  if (Object.hasOwn(value, 'directScore')) metadata.directScore = normalizeRatingScore(value.directScore);
  else if (infer && mode === 'simple') metadata.directScore = score;
  if (Array.isArray(value.criteriaOrder)) metadata.criteriaOrder = [...new Set(value.criteriaOrder.filter((id) => typeof id === 'string'))];
  return metadata;
}

export function effectiveEntryScore(value = {}) {
  return normalizeRatingScore(Object.hasOwn(value, 'score') && value.evaluationMode
    ? value.score : value.score ?? calculateCriteriaAverage(value.criteria));
}

export const RATING_CATEGORIES = Object.freeze([
  // Las notas existentes menores a 1 conservan la categoría mínima; 0 sigue sin valorar.
  { id: 'terrible', max: 1.9 },
  { id: 'awful', max: 2.9 },
  { id: 'bad', max: 3.9 },
  { id: 'weak', max: 4.9 },
  { id: 'mediocre', max: 5.9 },
  { id: 'acceptable', max: 6.9 },
  { id: 'solid', max: 7.9 },
  { id: 'standout', max: 8.9 },
  { id: 'excellent', max: 9.9 },
  { id: 'masterpiece', max: 10 },
]);

export function getRatingCategory(value) {
  const score = normalizeRatingScore(value);
  return score === null || score < 0.1 ? null : RATING_CATEGORIES.find((category) => score <= category.max) ?? null;
}

export function getRatingCategoryId(value) {
  return getRatingCategory(value)?.id ?? 'unrated';
}

export function normalizeSentiment(value) {
  return VALID_SENTIMENTS.has(value) ? value : '';
}

export function normalizeCriterionNote(note) {
  if (typeof note === 'string') {
    return { text: note, sentiment: '' };
  }

  if (!note || typeof note !== 'object') {
    return { text: '', sentiment: '' };
  }

  const text =
    typeof note.text === 'string'
      ? note.text
      : typeof note.comment === 'string'
        ? note.comment
        : '';

  return {
    text,
    sentiment: normalizeSentiment(note.sentiment),
  };
}

function normalizeCriterionNotes(notes) {
  const source = Array.isArray(notes) ? notes : typeof notes === 'string' ? [notes] : [];
  return source.map(normalizeCriterionNote).filter((note) => note.text);
}

export function normalizeCriteriaRatings(criteria) {
  if (!criteria || typeof criteria !== 'object' || Array.isArray(criteria)) return {};

  return Object.entries(criteria).reduce((normalized, [criterionId, value]) => {
    if (!value || typeof value !== 'object') {
      const score = normalizeRatingScore(value);
      if (score !== null) {
        normalized[criterionId] = { score, notes: [] };
      }
      return normalized;
    }

    const score = normalizeRatingScore(value.score);
    let notes = [];
    notes = normalizeCriterionNotes(value.notes);

    const customName =
      typeof value.name === 'string' && value.name.trim() ? value.name.trim() : undefined;

    if (score !== null || notes.length > 0 || customName) {
      normalized[criterionId] = {
        score,
        notes,
        ...(customName ? { name: customName } : {}),
      };
    }
    return normalized;
  }, {});
}

export function calculateCriteriaAverage(criteria) {
  if (!criteria || typeof criteria !== 'object') return null;
  const validScores = Object.values(criteria)
    .map((entry) =>
      typeof entry === 'object' ? normalizeRatingScore(entry?.score) : normalizeRatingScore(entry),
    )
    .filter((score) => score !== null);

  if (validScores.length === 0) return null;
  const total = validScores.reduce((sum, score) => sum + score, 0);
  return Math.round((total / validScores.length) * 10) / 10;
}

export function normalizeEpisodeRatings(ratings) {
  if (!ratings || typeof ratings !== 'object' || Array.isArray(ratings)) return {};

  return Object.entries(ratings).reduce((normalized, [episode, rating]) => {
    const episodeNumber = Number(episode);
    if (
      !Number.isFinite(episodeNumber) ||
      episodeNumber < 0 ||
      !rating ||
      typeof rating !== 'object'
    ) {
      return normalized;
    }

    const criteria = normalizeCriteriaRatings(rating.criteria);
    const score = effectiveEntryScore(rating);
    const rawComment = typeof rating.comment === 'string' ? rating.comment : '';
    const sentiment = normalizeSentiment(rating.sentiment);

    if (score === null && !rawComment.trim() && !sentiment && Object.keys(criteria).length === 0 && !rating.evaluationMode && !rating.criteriaOrder) {
      return normalized;
    }

    normalized[String(episodeNumber)] = {
      score,
      sentiment,
      comment: rawComment,
      criteria,
      ...ratingMetadata(rating),
      updatedAt: rating.updatedAt || null,
    };
    return normalized;
  }, {});
}

export function getEpisodeRating(anime, episodeNumber) {
  if (!anime || !Number.isFinite(Number(episodeNumber))) return null;
  return normalizeEpisodeRatings(anime.episodeRatings)[String(Number(episodeNumber))] || null;
}

export function hasEpisodeReview(rating) {
  if (!rating) return false;
  return (
    normalizeRatingScore(rating.score) !== null ||
    Boolean(rating.comment?.trim()) ||
    Boolean(rating.sentiment) ||
    Object.values(normalizeCriteriaRatings(rating.criteria)).some((entry) => entry.score !== null || entry.notes.length > 0)
  );
}

export function getWatchedRatedEpisodes(anime) {
  const watchedEpisodes = new Set(
    Array.isArray(anime?.watchedEpisodes) ? anime.watchedEpisodes : [],
  );
  const ratings = normalizeEpisodeRatings(anime?.episodeRatings);

  return Object.entries(ratings)
    .map(([episode, rating]) => ({ episode: Number(episode), rating }))
    .filter(
      ({ episode, rating }) =>
        watchedEpisodes.has(episode) && normalizeRatingScore(rating.score) !== null,
    )
    .sort((first, second) => first.episode - second.episode);
}

export function calculateEpisodeAverage(anime) {
  const ratedEpisodes = getWatchedRatedEpisodes(anime);
  if (ratedEpisodes.length === 0) return null;

  const total = ratedEpisodes.reduce(
    (sum, entry) => sum + normalizeRatingScore(entry.rating.score),
    0,
  );
  return Math.round((total / ratedEpisodes.length) * 10) / 10;
}

function getManualSeriesScore(anime) {
  return normalizeRatingScore(anime?.userScore);
}

export function getSeriesScoreBreakdown(anime) {
  const episodes = getWatchedRatedEpisodes(anime);
  const episodeSum = episodes.reduce((sum, entry) => sum + entry.rating.score, 0);
  const episodeCount = episodes.length;
  const round = (value) => Math.round(value * 10) / 10;
  const automatic = episodeCount > 0 ? round(episodeSum / episodeCount) : null;
  const manualScore = getManualSeriesScore(anime);
  const hasRatedEpisodes = Object.values(normalizeEpisodeRatings(anime?.episodeRatings)).some((entry) => entry.score !== null);
  const hasAutoRatings = hasRatedEpisodes;
  const mode = anime?.userScoreMode;
  const isManual = mode === 'manual' || (!mode && manualScore !== null && !hasAutoRatings);
  return {
    mode: isManual ? 'manual' : 'episode_average',
    episodeCount,
    episodeSum,
    episodeAverage: episodeCount ? round(episodeSum / episodeCount) : null,
    automatic,
    effective: isManual ? manualScore : automatic,
  };
}

export function getEffectiveSeriesScore(anime) {
  return getSeriesScoreBreakdown(anime).effective;
}

export function upsertEpisodeRating(anime, episodeNumber, ratingInput) {
  if (!anime || !Number.isFinite(Number(episodeNumber))) return anime;

  const episodeKey = String(Number(episodeNumber));
  const ratings = anime.episodeRatings && typeof anime.episodeRatings === 'object' && !Array.isArray(anime.episodeRatings) ? { ...anime.episodeRatings } : {};
  const criteria = normalizeCriteriaRatings(ratingInput?.criteria);
  const computedCriteriaScore = calculateCriteriaAverage(criteria);
  const score = Object.hasOwn(ratingInput || {}, 'score') && ratingInput?.evaluationMode
    ? normalizeRatingScore(ratingInput.score) : normalizeRatingScore(ratingInput?.score ?? computedCriteriaScore);
  const rawComment = typeof ratingInput?.comment === 'string' ? ratingInput.comment : '';
  const sentiment = normalizeSentiment(ratingInput?.sentiment);

  if (score === null && !rawComment.trim() && !sentiment && Object.keys(criteria).length === 0 && !ratingInput?.evaluationMode && !ratingInput?.criteriaOrder) {
    delete ratings[episodeKey];
  } else {
    ratings[episodeKey] = {
      ...ratings[episodeKey],
      ...ratingMetadata(ratingInput),
      score,
      comment: rawComment,
      sentiment,
      criteria: ratingInput?.criteria || {},
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    ...anime,
    episodeRatings: ratings,
    lastUpdated: new Date().toISOString(),
  };
}

export function updateSeriesRating(anime, { mode, score }) {
  if (!anime) return anime;

  const nextMode = mode === 'manual' ? 'manual' : 'episode_average';
  const normalizedScore = normalizeRatingScore(score);
  return {
    ...anime,
    userScore: nextMode === 'manual' ? normalizedScore || 0 : anime.userScore || 0,
    userScoreMode: nextMode,
    lastUpdated: new Date().toISOString(),
  };
}

export function updateSeriesReview(anime, review) {
  if (!anime) return anime;
  const rawReview = typeof review === 'string' ? review : '';
  return {
    ...anime,
    seriesReview: rawReview,
    lastUpdated: new Date().toISOString(),
  };
}
