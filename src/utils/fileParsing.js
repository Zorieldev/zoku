import {
  STRIPPABLE_TEMP_EXTENSIONS,
  STRIPPABLE_VIDEO_EXTENSIONS,
  TEMP_DOWNLOAD_EXTENSIONS,
  VIDEO_EXTENSIONS,
} from "../constants";

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildExtensionRegex(extensions) {
  return new RegExp(`\\.(?:${extensions.map(escapeRegExp).join("|")})$`, "i");
}

const VIDEO_EXTENSIONS_PATTERN = buildExtensionRegex(VIDEO_EXTENSIONS);
const TEMP_DOWNLOAD_EXTENSIONS_PATTERN = buildExtensionRegex(TEMP_DOWNLOAD_EXTENSIONS);
const STRIPPABLE_VIDEO_PATTERN = buildExtensionRegex(STRIPPABLE_VIDEO_EXTENSIONS);
const STRIPPABLE_TEMP_PATTERN = buildExtensionRegex(STRIPPABLE_TEMP_EXTENSIONS);

export function isVideoFileName(value) {
  return VIDEO_EXTENSIONS_PATTERN.test(String(value || ""));
}

export function hasTempDownloadExtension(value) {
  return TEMP_DOWNLOAD_EXTENSIONS_PATTERN.test(String(value || ""));
}

function stripKnownFileExtension(value) {
  return String(value || "")
    .replace(STRIPPABLE_TEMP_PATTERN, "")
    .replace(STRIPPABLE_VIDEO_PATTERN, "");
}

function normalizeEpisodeSeparators(value) {
  return String(value || "")
    .replace(/[._]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function removeTechnicalMetadata(value) {
  let clean = value;

  [
    /\b(?:2160|1080|720|480|360)p\b/gi,
    /\b4k\b/gi,
    /\b[,.\s_-]*[xh][\s._-]?26[45]\b/gi,
    /\bhevc\b/gi,
    /\baac\d?(?:[._]\d)?\b/gi,
    /\b(?:10|8)bit\b/gi,
    /\bv[1-9]\b/gi,
    /\bbatch\b/gi,
    /\bweb(?:[._-]?dl)?\b/gi,
    /\bbluray\b/gi,
    /\b(?:jpn|multi|msubs?|subs?|toons?hub|cr)\b/gi,
  ].forEach((pattern) => {
    clean = clean.replace(pattern, " ");
  });

  return clean;
}

function removeSeasonMarkers(value) {
  return value
    .replace(/\bs(?:eason)?\s*\d{1,2}\b/gi, " ")
    .replace(/\b\d{1,2}(?:st|nd|rd|th)\s+season\b/gi, " ")
    .replace(/\b(?:part|pt|cour|vol|volume|chapter)\s*\d{1,3}\b/gi, " ")
    .replace(/\b\d{1,3}\s*(?:st|nd|rd|th)?\s*(?:part|pt|cour|vol|volume)\b/gi, " ")
    .replace(/\b\d{1,2}\s*[-\s\u2013\u2014~.]*\s*(?:ova|ona|oad|special|movie|film)\b/gi, " ");
}

/**
 * Extrae el numero de episodio del nombre del archivo de forma avanzada.
 * @param {string} fileName Nombre del archivo
 * @param {string|string[]} ignoreContext Uno o varios strings que deberian ignorarse (como el titulo del anime)
 * @returns {number|null} El numero de episodio detectado
 */
export function extractEpisodeNumber(fileName, ignoreContext = []) {
  if (!fileName) return null;

  const name = stripKnownFileExtension(fileName).toLowerCase();
  const normalizedName = normalizeEpisodeSeparators(name);
  let cleanName = name;

  const seasonEpisodeMatch =
    normalizedName.match(/(?:^|[^a-z0-9])s\d{1,2}\s*e\s*0*(\d{1,4})(?:\b|[^0-9])/i) ||
    normalizedName.match(/(?:^|[^a-z0-9])\d{1,2}x0*(\d{1,4})(?:\b|[^0-9])/i);
  if (seasonEpisodeMatch) return parseInt(seasonEpisodeMatch[1], 10);

  // Limpieza de HASH/CRC (ej: [E0D8E966]) al final para evitar numeros falsos.
  cleanName = cleanName.replace(/[[(\s][a-f0-9]{8}[\])\s]*$/i, " ");

  // Elimina tags de Fansub como [Erai-raws] o [Subs].
  cleanName = cleanName.replace(/^\[[^\]]+\]\s*/, "");

  // Elimina bloques [metadata] restantes (codec, audio, resolucion, subs, etc.).
  cleanName = cleanName.replace(/\[[^\]]*\]/g, " ");
  cleanName = removeTechnicalMetadata(cleanName);
  cleanName = removeSeasonMarkers(cleanName);

  // El patron "Nombre - 01" es el estandar mas fiable en naming de anime.
  const trimmedForHyphen = cleanName.replace(/(?:\s*-\s*)+$/, "");
  const lastHyphenIndex = trimmedForHyphen.lastIndexOf(" - ");
  if (lastHyphenIndex !== -1) {
    const afterHyphen = trimmedForHyphen.substring(lastHyphenIndex + 3).trim();
    const match = afterHyphen.match(/^0*(\d{1,3})(?:\b|[^0-9])/);
    if (match) return parseInt(match[1], 10);
  }

  // Elimina el titulo/contexto para evitar numeros falsos dentro del nombre de la serie.
  const context = Array.isArray(ignoreContext) ? ignoreContext : [ignoreContext];
  context.forEach((item) => {
    if (item && typeof item === "string") {
      const escapedRaw = escapeRegExp(item.toLowerCase());
      const escapedNormalized = escapeRegExp(normalizeEpisodeSeparators(item.toLowerCase()));

      cleanName = cleanName.replace(new RegExp(escapedRaw, "g"), " ");
      cleanName = normalizeEpisodeSeparators(cleanName).replace(new RegExp(escapedNormalized, "g"), " ");
    }
  });

  cleanName = removeSeasonMarkers(normalizeEpisodeSeparators(removeTechnicalMetadata(cleanName)));

  // Busca prefijos explicitos de episodio.
  const priorityMatch = cleanName.match(/(?:^|[^a-z])(?:ep|e|cap|episode)\s*0*(\d{1,4})(?:\b|[^0-9])/i);
  if (priorityMatch) return parseInt(priorityMatch[1], 10);

  // Fallback para peliculas: si no hay numero pero indica "movie/film", asumimos Ep 1.
  const isMovieKeywords = cleanName.includes("movie") || cleanName.includes("film") || name.includes("movie");
  if (isMovieKeywords) {
    const anyNumber = cleanName.match(/\d+/);
    if (!anyNumber || parseInt(anyNumber[0], 10) === 1) return 1;
  }

  const allNumbers = cleanName.match(/\d{1,4}/g);
  if (allNumbers) {
    const nonYearNumbers = allNumbers.filter((n) => {
      const num = parseInt(n, 10);
      return !(num >= 1970 && num <= 2030);
    });

    if (nonYearNumbers.length > 0) {
      return parseInt(nonYearNumbers[nonYearNumbers.length - 1], 10);
    }
    return null;
  }

  return null;
}

/**
 * Detecta numeros que aparecen en TODOS los archivos de una carpeta.
 * Estos numeros son parte del titulo, no numeros de episodio.
 * Util para titulos como "86", "7Seeds", "re:zero season 2", etc.
 * @param {string[]} fileNames Lista de nombres de archivo
 * @returns {number[]} Numeros constantes entre todos los archivos
 */
export function detectConstantNumbers(fileNames) {
  if (!fileNames || fileNames.length < 2) return [];

  const numbersPerFile = fileNames.map((name) => {
    const clean = stripKnownFileExtension(name).toLowerCase();
    return (clean.match(/\d+/g) || []).map(Number);
  });

  const first = numbersPerFile[0];
  return first.filter((num) => numbersPerFile.every((nums) => nums.includes(num)));
}

const NON_FANSUB_TAG =
  /^(?:\d{3,4}p|\d{3,4}\s*[x×]\s*\d{3,4}|4k|8k|hevc|h\.?26[45]|x26[45]|av1|aac|flac|opus|10[- ]?bit|8[- ]?bit|web(?:-?dl)?|blu-?ray|bdrip|hdtv|proper|repack|multi|dual audio|eng|english|jpn|japanese|esp|spa|spanish|french|german|russian|vost(?:fr|es)?|subs?|complete|batch)$/i;

function extractLeadingFansubTag(rawName) {
  const candidate = String(rawName || "").match(/^\s*\[([^\]]{2,40})\]/)?.[1]?.trim();
  if (
    !candidate ||
    NON_FANSUB_TAG.test(candidate) ||
    /\b(?:\d{3,4}p|\d{3,4}\s*[x×]\s*\d{3,4}|4k|8k|hevc|h\.?26[45]|x26[45]|av1|aac|flac|opus|10[- ]?bit|8[- ]?bit)\b/i.test(candidate) ||
    /^[\da-f]{8,}$/i.test(candidate) ||
    !/[a-z]/i.test(candidate)
  ) {
    return null;
  }
  return candidate;
}

/**
 * Extrae los nombres de fansub detectados en prefijos `[Grupo]` de archivos locales,
 * con fallback opcional al nombre de la carpeta (p. ej. batches o carpetas offline).
 *
 * @param {Array<string|{name?: string}>} files
 * @param {string} [fallbackName]
 * @returns {string[]}
 */
export function getDetectedFansubs(files = [], fallbackName = "") {
  const fansubs = new Map();
  const list = Array.isArray(files) ? files : [];

  list.forEach((file) => {
    const rawName = typeof file === "string" ? file : file?.name;
    const candidate = extractLeadingFansubTag(rawName);
    if (!candidate) return;
    const key = candidate.toLocaleLowerCase("es");
    if (!fansubs.has(key)) fansubs.set(key, candidate);
  });

  if (fansubs.size === 0 && fallbackName) {
    const fallbackCandidate = extractLeadingFansubTag(fallbackName);
    if (fallbackCandidate) {
      fansubs.set(fallbackCandidate.toLocaleLowerCase("es"), fallbackCandidate);
    }
  }

  return [...fansubs.values()].sort((first, second) => first.localeCompare(second, "es"));
}
