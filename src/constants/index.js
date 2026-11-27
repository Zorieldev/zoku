export const WATCH_TIMER_MS = 60 * 1000; // 1 minuto exacto de reproducción para marcar como visto
export const METADATA_REFRESH_DAYS = 7;
export const TORRENT_REFRESH_INTERVAL_MS = 10 * 60 * 1000;
/**
 * ID de ruta usado para carpetas huérfanas (sin anime vinculado).
 * Cuando se navega a /anime/:id, si id === ORPHAN_ANIME_ID, la página
 * AnimeDetails entra en modo "carpeta sin vincular" y muestra el contenido
 * de la carpeta indicada en ?folder=... para que el usuario pueda vincularla.
 *
 * @type {string}
 */
export const ORPHAN_ANIME_ID = "orphan";

export const USER_STATUSES = Object.freeze([
  "WATCHING",
  "COMPLETED",
  "PAUSED",
  "DROPPED",
  "PLAN_TO_WATCH",
]);

export function createEmptyStatusCounts() {
  return {
    WATCHING: 0,
    COMPLETED: 0,
    PAUSED: 0,
    DROPPED: 0,
    PLAN_TO_WATCH: 0,
  };
}

// Extensiones de video soportadas por el escáner y reproductor de Zoku (paridad con Rust secure_fs.rs).
export const VIDEO_EXTENSIONS = Object.freeze(["mkv", "mp4", "avi", "webm", "mov"]);

// Extensiones de descargas parciales activas monitoreadas en la biblioteca (paridad con Rust secure_fs.rs).
export const TEMP_DOWNLOAD_EXTENSIONS = Object.freeze(["!qb", "part", "bc!"]);

// Extensiones adicionales reconocidas al limpiar nombres o alias de archivos externos.
const EXTRA_STRIPPABLE_VIDEO_EXTENSIONS = Object.freeze(["m4v", "flv", "wmv", "ts"]);
const EXTRA_STRIPPABLE_TEMP_EXTENSIONS = Object.freeze(["crdownload", "tmp"]);

export const STRIPPABLE_VIDEO_EXTENSIONS = Object.freeze([
  ...VIDEO_EXTENSIONS,
  ...EXTRA_STRIPPABLE_VIDEO_EXTENSIONS,
]);
export const STRIPPABLE_TEMP_EXTENSIONS = Object.freeze([
  ...TEMP_DOWNLOAD_EXTENSIONS,
  ...EXTRA_STRIPPABLE_TEMP_EXTENSIONS,
]);

export const SUPPORTED_RESOLUTIONS = ["1080p", "720p", ""];

export const ONBOARDING_FANSUBS_ES = ["Erai-raws", "DKB", "Judas"];
export const ONBOARDING_FANSUBS_EN = ["SubsPlease", "Erai-raws", "DKB", "Judas", "ASW", "ToonsHub"];

export const PRESET_FANSUBS = ["SubsPlease", "Erai-raws", "ASW", "Judas", "ToonsHub", "Ember", "LostYears", "Yameii", "DKB"];

/**
 * Detalle de cada preset: idioma por defecto, categoría Nyaa y soporte de subtítulos en español.
 *
 * - nyaaCategory: "1_2" = english-translated, "1_3" = non-english
 * - hasSpanishSubs: true si el fansub sube en 1_2 pero incluye subs .es internos
 */
export const PRESET_FANSUBS_DETAIL = [
  { name: "SubsPlease", defaultLang: "en", nyaaCategory: "1_2", hasSpanishSubs: false, useResolutionFilter: true },
  { name: "Erai-raws", defaultLang: "en", nyaaCategory: "1_2", hasSpanishSubs: true, useResolutionFilter: true },
  { name: "ASW", defaultLang: "en", nyaaCategory: "1_2", hasSpanishSubs: false, useResolutionFilter: true },
  { name: "Judas", defaultLang: "en", nyaaCategory: "1_2", hasSpanishSubs: true, useResolutionFilter: true },
  { name: "ToonsHub", defaultLang: "en", nyaaCategory: "1_2", hasSpanishSubs: false, useResolutionFilter: true },
  { name: "Ember", defaultLang: "en", nyaaCategory: "1_2", hasSpanishSubs: false, useResolutionFilter: true },
  { name: "LostYears", defaultLang: "en", nyaaCategory: "1_2", hasSpanishSubs: false, useResolutionFilter: true },
  { name: "Yameii", defaultLang: "en", nyaaCategory: "1_2", hasSpanishSubs: false, useResolutionFilter: true },
  { name: "DKB", defaultLang: "en", nyaaCategory: "1_2", hasSpanishSubs: true, useResolutionFilter: true },
];
