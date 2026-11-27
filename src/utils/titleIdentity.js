import {
  STRIPPABLE_TEMP_EXTENSIONS,
  STRIPPABLE_VIDEO_EXTENSIONS,
  TEMP_DOWNLOAD_EXTENSIONS,
  VIDEO_EXTENSIONS,
} from "../constants";

const escapeExt = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const STRIPPABLE_TEMP_PATTERN = new RegExp(`\\.(?:${STRIPPABLE_TEMP_EXTENSIONS.map(escapeExt).join("|")})$`, "i");
const STRIPPABLE_ALL_PATTERN = new RegExp(
  `\\.(?:${[...STRIPPABLE_VIDEO_EXTENSIONS, ...STRIPPABLE_TEMP_EXTENSIONS].map(escapeExt).join("|")})$`,
  "i",
);
const VIDEO_EXT_GROUP = VIDEO_EXTENSIONS.map(escapeExt).join("|");
const TEMP_EXT_GROUP = TEMP_DOWNLOAD_EXTENSIONS.map(escapeExt).join("|");

export function stripFileExtension(value) {
  let name = String(value);
  // Elimina extensiones temporales de descarga comunes
  name = name.replace(STRIPPABLE_TEMP_PATTERN, "");
  // Elimina la extensión real (.mkv, .mp4, etc.)
  return name.replace(/\.[^/.]+$/, "");
}

const normalizeCache = new Map();
const MAX_NORMALIZE_CACHE = 3000;

const baseTitleCache = new Map();
const MAX_BASE_TITLE_CACHE = 2500;

const seasonNumberCache = new Map();
const MAX_SEASON_NUMBER_CACHE = 2500;

export function normalizeForSearch(text) {
  if (!text) return "";

  const key = String(text);
  const cached = normalizeCache.get(key);
  if (cached !== undefined) return cached;

  const raw = key.toLowerCase();
  let normalized = raw
    .replace(/[-_.:★☆×・~+/]+/g, " ")
    .replace(/[^a-z0-9 ]/g, "")
    .trim()
    .replace(/\s+/g, " ");

  if (!/\d/.test(normalized) && !/[-_.:★☆×・~+/]/.test(raw) && /\s{2,}/.test(raw)) {
    normalized = normalized.replace(/\s+/g, "");
  }

  if (normalizeCache.size >= MAX_NORMALIZE_CACHE) {
    const oldest = normalizeCache.keys().next().value;
    if (oldest !== undefined) normalizeCache.delete(oldest);
  }
  normalizeCache.set(key, normalized);

  return normalized;
}

export function superNormalize(str) {
  if (!str) return "";
  return String(str).toLowerCase().replace(/[^a-z0-9]/g, "");
}

const JUNK_PATTERNS = [
  /2160p/gi,
  /4k/gi,
  /1080p/gi,
  /720p/gi,
  /480p/gi,
  /360p/gi,
  /bdrip/gi,
  /h264/gi,
  /x264/gi,
  /h265/gi,
  /x265/gi,
  /hevc/gi,
  /10bit/gi,
  /8bit/gi,
  /multi-?subs?/gi,
  /aac/gi,
  /dual-audio/gi,
  /bluray/gi,
  /web-?dl/gi,
  /hd/gi,
  /remux/gi,
];

function computeBaseTitle(fileName) {
  let name = stripFileExtension(fileName);
  name = name.replace(/\[.*?\]/g, "");
  name = name.replace(/\(.*?\)/g, "");
  name = name.replace(/\{.*?\}/g, "");
  name = name.trim();

  // Proteger patrón SxxEyy / xxXyy (ej: "Anime - S02E01", "Anime.S01E02.Fortress.Takeover.1080p...", "Anime S2E1")
  const sEpisodeMatch = name.match(
    /^(.+?)(?:\s*[-–~.]\s*|\s+)(?:S(\d{1,2})\s*E\d{1,4}|(\d{1,2})\s*x\s*\d{1,4})(?:\s*[~-]\s*E?\d{1,4})?(?:v\d{1,2})?(?=$|[\s\-_.:~])/i,
  );
  if (sEpisodeMatch) {
    const seasonNum = Number.parseInt(sEpisodeMatch[2] || sEpisodeMatch[3], 10);
    let cleanPrefix = sEpisodeMatch[1].replace(/[\s\-_.:]+$/, "").trim();
    if (cleanPrefix.includes(".") && !cleanPrefix.includes(" ")) {
      cleanPrefix = cleanPrefix.replace(/[._]+/g, " ").replace(/\s+/g, " ").trim();
    }
    if (seasonNum >= 2 && seasonNum <= 20) {
      return `${cleanPrefix} S${seasonNum}`.trim();
    }
    return cleanPrefix;
  }

  // Proteger patrón "Anime S2 - 06" / "Anime S02 - 06" (marcador S explícito + episodio)
  const sMarkerEpisodeMatch = name.match(
    /^(.+?)\s+S(\d{1,2})\s*[-–~.]\s*\d{1,4}(?:\s*[~-]\s*\d{1,4})?(?:[\s._-]*v\d{1,2})?\s*$/i,
  );
  if (sMarkerEpisodeMatch) {
    const seasonNum = Number.parseInt(sMarkerEpisodeMatch[2], 10);
    if (seasonNum >= 2 && seasonNum <= 20) {
      return `${sMarkerEpisodeMatch[1].trim()} S${seasonNum}`.trim();
    }
    // S1/S01: no añadir marcador, cae al flujo normal
  }

  // Proteger patrón "Anime Part 2 - 06" / "Anime Cour 2 - 06" / "Anime Part II - 06"
  const partEpisodeMatch = name.match(
    /^(.+?)\s+((?:Part|Parte|Cour)\s+(?:0?[2-9]|1[0-9]|20|II|III|IV|V|VI|VII|VIII|IX|X))\s*[-–~.]\s*\d{1,4}(?:\s*[~-]\s*\d{1,4})?(?:[\s._-]*v\d{1,2})?\s*$/i,
  );
  if (partEpisodeMatch) {
    return `${partEpisodeMatch[1].trim()} ${partEpisodeMatch[2].trim()}`.trim();
  }

  // Proteger patrón de temporada + episodio al final (ej: "Anime 3 - 06" o "Anime 3 - 01~10")
  const seasonEpisodeMatch = name.match(
    /^(.+?)\s+(\d{1,2})\s*[-–~.]\s*\d{1,4}(?:\s*[~-]\s*\d{1,4})?(?:[\s._-]*v\d{1,2})?\s*$/i,
  );
  if (seasonEpisodeMatch) {
    const seasonNum = Number.parseInt(seasonEpisodeMatch[2], 10);
    if (seasonNum >= 2 && seasonNum <= 20) {
      return `${seasonEpisodeMatch[1].trim()} ${seasonNum}`.trim();
    }
  }

  JUNK_PATTERNS.forEach((pattern) => {
    name = name.replace(pattern, "");
  });

  // Eliminar combinaciones SxxEyy (S01E02, S1E2), pero preservar la temporada si ≥ 2.
  // S01E02 → '' (temporada 1 redundante), S02E01 → 'S2' (temporada preservada).
  name = name.replace(
    /(?:^|[\s\-_.[(]+)S(\d{1,2})\s*E\d{1,4}(?:[\s._-]*v\d{1,2})?(?=$|[\s\-_.[\])])/gi,
    (_match, seasonStr) => {
      const n = Number.parseInt(seasonStr, 10);
      return n >= 2 ? ` S${n}` : "";
    },
  );

  // Eliminar S1/S01 / Season 1 / Part 1 / Cour 1 (temporada/parte 1 es redundante con el título base).
  // S2+, Season 2+, Part 2+ se preservan como parte de la identidad para diferenciar temporadas.
  name = name.replace(/\bS0?1\b/gi, "");
  name = name.replace(/\bSeason\s*1\b/gi, "");
  name = name.replace(/\b(?:Part|Parte|Cour)\s*0?1\b/gi, "");
  name = name.replace(/\bv[0-9]{1}\b/gi, "");

  // Proteger un número final de temporada al final de la cadena si ya no hay episodios (ej: "Anime 3")
  const seasonOnlyMatch = name.match(/^(.+?)\s+([2-5])\s*$/i);
  if (seasonOnlyMatch) {
    return `${seasonOnlyMatch[1].trim()} ${seasonOnlyMatch[2]}`.trim();
  }

  // Proteger marcador S explícito al final sin episodio (ej: "Anime S2", "Anime S03")
  const sOnlyMatch = name.match(/^(.+?)\s+S(0?[2-9]|1[0-9]|20)\s*$/i);
  if (sOnlyMatch) {
    return `${sOnlyMatch[1].replace(/[\s\-_.:]+$/, "").trim()} S${Number.parseInt(sOnlyMatch[2], 10)}`.trim();
  }

  // Proteger marcador Part/Cour al final sin episodio (ej: "Anime Part 2", "Anime Cour 2", "Anime Part II")
  const partOnlyMatch = name.match(
    /^(.+?)\s+((?:Part|Parte|Cour)\s+(?:0?[2-9]|1[0-9]|20|II|III|IV|V|VI|VII|VIII|IX|X))\s*$/i,
  );
  if (partOnlyMatch) {
    return `${partOnlyMatch[1].trim()} ${partOnlyMatch[2].trim()}`.trim();
  }

  name = name.replace(
    /(?:[ \-_.]+(?:(?:episode|ep|e|cap)\s*)?\d{1,4}(?:\s*[-~]\s*\d{1,4})?(?:[\s._-]*v\d{1,2})?)(?:\s*[-_.[(]?\s*(?:end|final|fin|completed|last)\s*[)\]]?)?\s*$/i,
    "",
  );
  // Limpiar marcadores "E02" sueltos que hayan quedado tras eliminar "S01E02"
  name = name.replace(/(?:[ \-_.]+)e\d{1,4}\s*$/i, "");
  name = name.replace(/(?:[ \-_.]+)(?:end|final|fin|completed|last)\s*$/i, "");

  name = name.replace(/^[ \-_.:]+|[ \-_.:]+$/g, "");
  name = name.replace(/\s+/g, " ");

  return name.trim() || stripFileExtension(fileName);
}

export function extractBaseTitle(fileName) {
  if (!fileName) return "";
  const key = String(fileName);
  const cached = baseTitleCache.get(key);
  if (cached !== undefined) return cached;

  const result = computeBaseTitle(key);

  if (baseTitleCache.size >= MAX_BASE_TITLE_CACHE) {
    const oldest = baseTitleCache.keys().next().value;
    if (oldest !== undefined) baseTitleCache.delete(oldest);
  }
  baseTitleCache.set(key, result);

  return result;
}

const ROOT_FILE_EXTENSION_PATTERN = new RegExp(
  `\\.(?:(?:${VIDEO_EXT_GROUP})(?:\\.(?:${TEMP_EXT_GROUP}))?|${TEMP_EXT_GROUP})$`,
  "i",
);
const ROOT_METADATA_SEPARATOR_PATTERN = /[\s._\-–—]/;
const ROOT_METADATA_PUNCTUATION_PATTERN = /[._\-–—]/;
const ROOT_TECHNICAL_TOKEN_PATTERN = /(?:webrip|web[ ._-]?dl|bluray|bdrip|remux|(?:2160|1080|720|480|360)p|(?:3840x2160|2560x1440|1920x1080|1280x720|854x480|640x480)|4k|[xh][ ._-]?26[45]|hevc|avc|av1|(?:8|10)bit|aac\d?|flac|opus|mkv|mp4|dual[ ._-]?audio|multi[ ._-]?subs?)/iy;

function isTechnicalMetadataBlock(name, start, end) {
  let hasToken = false;
  while (start < end) {
    if (ROOT_METADATA_SEPARATOR_PATTERN.test(name[start])) {
      start++;
      continue;
    }

    ROOT_TECHNICAL_TOKEN_PATTERN.lastIndex = start;
    if (!ROOT_TECHNICAL_TOKEN_PATTERN.test(name) || ROOT_TECHNICAL_TOKEN_PATTERN.lastIndex > end) return false;
    start = ROOT_TECHNICAL_TOKEN_PATTERN.lastIndex;
    hasToken = true;
    if (start < end && !ROOT_METADATA_SEPARATOR_PATTERN.test(name[start])) return false;
  }
  return hasToken;
}

function normalizeRootMetadataSuffix(name) {
  const end = ROOT_FILE_EXTENSION_PATTERN.exec(name)?.index ?? name.length;
  const crcStart = end - 10;
  if (crcStart < 0 || name[crcStart] !== "[" || name[end - 1] !== "]") return name;
  for (let index = crcStart + 1; index < end - 1; index++) {
    const code = name.charCodeAt(index);
    if (!(code >= 48 && code <= 57) && !(code >= 65 && code <= 70) && !(code >= 97 && code <= 102)) return name;
  }

  let start = crcStart;
  let needsNormalization = false;
  while (start > 0) {
    let blockEnd = start - 1;
    let hasPunctuation = false;
    while (blockEnd >= 0 && ROOT_METADATA_SEPARATOR_PATTERN.test(name[blockEnd])) {
      if (ROOT_METADATA_PUNCTUATION_PATTERN.test(name[blockEnd])) hasPunctuation = true;
      blockEnd--;
    }
    if (name[blockEnd] !== "]") break;

    const blockStart = name.lastIndexOf("[", blockEnd);
    // Un bloque ambiguo invalida la cadena completa; no inferir temporadas o especiales.
    if (blockStart === -1 || !isTechnicalMetadataBlock(name, blockStart + 1, blockEnd)) return name;
    needsNormalization ||= hasPunctuation;
    start = blockStart;
  }

  if (!needsNormalization) return name;
  if (name.lastIndexOf("[", start - 1) > name.lastIndexOf("]", start - 1)) return name;
  return name.slice(0, start) + name.slice(start, end).replace(/\][\s._\-–—]+(?=\[)/g, "]") + name.slice(end);
}

export function extractRootFileBaseTitle(fileName) {
  if (!fileName) return "";
  const name = String(fileName);
  const normalized = normalizeRootMetadataSuffix(name);
  // El resultado corregido pertenece al escáner, no a la caché del parser compartido.
  return normalized === name ? extractBaseTitle(name) : computeBaseTitle(normalized);
}

export function deriveTorrentAliasFromTitle(rawTitle) {
  if (!rawTitle) return "";

  const groupMatch = String(rawTitle).match(/^\s*(\[[^\]]+\])\s*(.*)$/);
  const group = groupMatch ? groupMatch[1].trim() : "";
  const titlePart = groupMatch ? groupMatch[2] : rawTitle;
  const trimmedTitlePart = String(titlePart || "").trim();

  if (group && /^\d{1,4}(?:\s*[-~]\s*\d{1,4})?$/.test(trimmedTitlePart)) {
    return group;
  }

  const baseTitle = extractBaseTitle(titlePart);

  if (!baseTitle) {
    return group || String(rawTitle).trim();
  }

  return group ? `${group} ${baseTitle}`.trim() : baseTitle;
}

export function buildTorrentMatchCandidates(input = {}) {
  const {
    torrentSearchTerm = null,
    torrentAlias = null,
    torrentTitle = null,
    animeTitleRomaji = null,
    animeTitleEnglish = null,
    synonyms = [],
  } = input || {};
  const normalizedSynonyms = Array.isArray(synonyms) ? synonyms : synonyms ? [synonyms] : [];

  return Array.from(
    new Set(
      [
        torrentSearchTerm,
        torrentAlias,
        torrentTitle ? deriveTorrentAliasFromTitle(torrentTitle) : null,
        animeTitleRomaji,
        animeTitleEnglish,
        ...normalizedSynonyms,
      ].filter(Boolean),
    ),
  );
}

const ROMAN_MAP = {
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
  IX: 9,
  X: 10,
};

const SEASON_ROMAN_MAP = {
  2: "II",
  3: "III",
  4: "IV",
  5: "V",
  6: "VI",
  7: "VII",
  8: "VIII",
  9: "IX",
  10: "X",
};

function getSeasonOrdinal(num) {
  if (num === 2) return "2nd";
  if (num === 3) return "3rd";
  return `${num}th`;
}

export function stripSeasonSuffix(text) {
  if (!text) return "";
  let clean = String(text).trim();
  clean = clean.replace(/\b\d{1,2}(?:st|nd|rd|th)\s+season\b/i, "");
  clean = clean.replace(/\b(?:season|temporada|saison|staffel)\s+\d{1,2}\b/i, "");
  clean = clean.replace(/(?:^|[\s\-_.[(])s\d{1,2}\s*$/i, "");
  clean = clean.replace(/\b(?:part|parte|cour)\s+(?:\d{1,2}|II|III|IV|V|VI|VII|VIII|IX|X)\s*$/i, "");
  clean = clean.replace(/\b(?:II|III|IV|V|VI|VII|VIII|IX|X)\s*$/i, "");
  clean = clean.replace(/\s+\d{1,2}\s*$/, "");
  return clean.replace(/[\s\-_.:]+$/, "").trim();
}

export function generateSeasonTitleVariants(title) {
  if (!title) return [];
  const season = extractSeasonNumber(title, { allowTrailingNumber: true });
  if (!season || season < 2 || season > 10) return [title];

  const base = stripSeasonSuffix(title);
  if (!base || base.length < 3) return [title];

  const roman = SEASON_ROMAN_MAP[season];
  const ordinal = getSeasonOrdinal(season);

  const variants = [
    title,
    `${base} ${ordinal} Season`,
    `${base} Season ${season}`,
    `${base} S${season}`,
    `${base} ${season}`,
  ];

  if (roman) {
    variants.push(`${base} ${roman}`);
  }

  return Array.from(new Set(variants.filter(Boolean)));
}

function computeSeasonNumber(raw, allowTrailingNumber) {
  const normalized = raw.toLowerCase();
  const patterns = [
    /\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i,
    /\b(?:season|temporada|saison|staffel)\s+(\d{1,2})\b/i,
    /\b(?:part|parte|cour)\s+(\d{1,2})\b/i,
    /(?:^|[\s\-_.[(])s(\d{1,2})\s*(?:e\d{1,4}|[\s\-_.[\])]|$)/i,
    /(?:^|[\s\-_.[(])(\d{1,2})\s*x\s*\d{1,4}(?:[\s\-_.[\])]|$)/i,
  ];

  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (match) {
      const value = Number.parseInt(match[1], 10);
      if (Number.isFinite(value) && value >= 1) return value;
    }
  }

  // Detección de números romanos tras part/parte/cour (ej: "Part II", "Cour III")
  const romanPartMatch = raw.match(/\b(?:part|parte|cour)\s+(II|III|IV|V|VI|VII|VIII|IX|X)\b/i);
  if (romanPartMatch) {
    return ROMAN_MAP[romanPartMatch[1].toUpperCase()];
  }

  let cleaned = raw
    .replace(STRIPPABLE_ALL_PATTERN, "")
    .replace(/\[.*?\]/g, "")
    .replace(/\(.*?\)/g, "")
    .trim();

  // Eliminar rango o número de episodio al final con separador explícito
  // para exponer el número de temporada que pueda estar detrás
  const stripped = cleaned
    .replace(/\s*[-–]\s*\d{1,4}\s*[~]\s*\d{1,4}\s*$/, "") // batch: "- 01~10"
    .replace(/\s*[-–]\s*\d{1,4}\s*$/, "") // single: "- 06"
    .trim();

  // Detección de números romanos (II a X) en mayúsculas al final
  const romanMatch = stripped.match(/\b(II|III|IV|V|VI|VII|VIII|IX|X)\s*$/);
  if (romanMatch) {
    return ROMAN_MAP[romanMatch[1]];
  }

  // Si se eliminó un episodio con separador (ej: "Título 3 - 06" → "Título 3"),
  // el número final expuesto es la temporada
  if (stripped !== cleaned) {
    const match = stripped.match(/^(.{5,})\s+(\d{1,2})\s*$/);
    if (match) {
      const num = Number.parseInt(match[2], 10);
      if (num >= 2 && num <= 20) return num;
    }
  }

  // Para carpetas y títulos de API: número final = temporada
  // Carpetas NO tienen número de episodio, así que "Anime 2" = temporada 2
  if (allowTrailingNumber) {
    const match = stripped.match(/^(.{5,})\s+(\d{1,2})\s*$/);
    if (match) {
      const num = Number.parseInt(match[2], 10);
      if (num >= 2 && num <= 20) return num;
    }
  }

  return null;
}

export function extractSeasonNumber(text, { allowTrailingNumber = false } = {}) {
  if (!text) return null;

  const raw = String(text);
  const cacheKey = `${allowTrailingNumber ? 1 : 0}:${raw}`;
  const cached = seasonNumberCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const result = computeSeasonNumber(raw, allowTrailingNumber);

  if (seasonNumberCache.size >= MAX_SEASON_NUMBER_CACHE) {
    const oldest = seasonNumberCache.keys().next().value;
    if (oldest !== undefined) seasonNumberCache.delete(oldest);
  }
  seasonNumberCache.set(cacheKey, result);

  return result;
}
