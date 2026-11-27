import i18n from "../i18n";
import { calculateUserStatus } from "./animeStatus";
import { normalizeFolderIdentity } from "./folderIdentity";

export const COMPLETION_CLEANUP_SOURCES = Object.freeze(["manual", "player", "metadata"]);
export const COMPLETION_CLEANUP_RESOLUTIONS = Object.freeze(["pending", "dismissed", "cleaned"]);

let completionCleanupSequence = 0;

/**
 * Normaliza la preferencia de limpieza al completar una serie.
 * Valores válidos: "all" | "manual" | "never". Cualquier otro cae en "all"
 * para mantener compatibilidad con settings legacy.
 *
 * @param {*} value - Valor crudo de settings.
 * @returns {string} Preferencia normalizada.
 */
export function normalizeCompletionCleanupPrompt(value) {
  return value === "manual" || value === "never" ? value : "all";
}

/**
 * Genera un id único para un ciclo de finalización sin depender de completedAt.
 * @returns {string} Id del ciclo.
 */
export function createCompletionCleanupId() {
  completionCleanupSequence += 1;
  return `completion-${Date.now().toString(36)}-${completionCleanupSequence.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function normalizeCompletionCleanupSource(source) {
  return COMPLETION_CLEANUP_SOURCES.includes(source) ? source : "manual";
}

function stripCompletionCleanup(entry) {
  const { completionCleanup: _discarded, ...rest } = entry;
  return rest;
}

/**
 * Registra el ciclo de finalización de un anime exclusivamente cuando existe una
 * transición efectiva (calculateUserStatus) de no-completo a COMPLETED.
 *
 * - Ya completo: conserva el ciclo existente (solo restaura el previo si se perdió).
 * - Legacy completo sin ciclo: no fabrica metadata.
 * - Salir de COMPLETED: elimina el ciclo.
 * - trackCompletion=false: proyección sin evento, no toca el objeto.
 *
 * @param {Object} previous - Entrada previa del anime.
 * @param {Object} next - Entrada resultante de la operación.
 * @param {Object} [options] - Opciones de la transición.
 * @param {string} [options.source="manual"] - Origen del ciclo ("manual" | "player" | "metadata").
 * @param {boolean} [options.trackCompletion=true] - false para proyecciones sin evento.
 * @param {Function} [options.createId=createCompletionCleanupId] - Generador de id inyectable.
 * @returns {Object} Entrada con el ciclo actualizado (mismo objeto si no aplica).
 */
export function transitionCompletionCleanup(previous, next, options = {}) {
  if (!next) return next;

  const {
    source = "manual",
    trackCompletion = true,
    createId = createCompletionCleanupId,
  } = options;
  if (!trackCompletion) return next;

  const nextStatus = calculateUserStatus(next);

  if (nextStatus !== "COMPLETED") {
    return next.completionCleanup ? stripCompletionCleanup(next) : next;
  }

  if (previous && calculateUserStatus(previous) === "COMPLETED") {
    if (next.completionCleanup) return next;
    if (previous.completionCleanup) {
      return { ...next, completionCleanup: previous.completionCleanup };
    }
    return next;
  }

  return {
    ...next,
    completionCleanup: {
      id: createId(),
      source: normalizeCompletionCleanupSource(source),
      resolution: "pending",
    },
  };
}

function resolveSuggestedFolderLabel(suggestedFolder, suggestedFolderLabel, candidateFolders) {
  if (typeof suggestedFolderLabel === "string" && suggestedFolderLabel.trim()) {
    return suggestedFolderLabel.trim();
  }
  const folder = suggestedFolder || candidateFolders[0] || null;
  return folder?.folderName || folder?.key || "";
}

function isEmptyFolder(folder) {
  return Array.isArray(folder?.files) && folder.files.length === 0;
}

/**
 * Resuelve el aviso de biblioteca de un anime de forma pura (sin I/O ni escrituras).
 *
 * Prioridad:
 * 1. Biblioteca desconocida / scope no listo / borrado en curso -> null.
 * 2. Error de escaneo o biblioteca inaccesible con vínculo/archivos afectados -> unavailable.
 * 3. COMPLETED -> completion_cleanup solo con ciclo pending, origen permitido y archivos
 *    confirmados borrables; en cualquier otro caso completado -> null.
 * 4. No completado -> reglas actuales de AnimeDetails + carpeta vinculada vacía.
 *
 * @param {Object} [input] - Entradas explícitas del selector.
 * @returns {Object|null} Aviso { tone, kind, message, actionLabel, description } o null.
 */
export function resolveAnimeLibraryNotice(input = {}) {
  const {
    anime = null,
    libraryAvailability = "unknown",
    libraryScopeReady = true,
    isDeletingFiles = false,
    isScanError = false,
    hasLocalFiles = false,
    hasDeletableFiles = false,
    linkedFolder = null,
    candidateFolders = [],
    suggestedFolder = null,
    suggestedFolderLabel = "",
    preference = "all",
  } = input ?? {};

  if (!anime) return null;

  const folders = Array.isArray(candidateFolders) ? candidateFolders : [];
  const linkedFolderName = normalizeFolderIdentity(anime.folderName);
  const libraryAffected = Boolean(linkedFolderName || hasLocalFiles);

  if (libraryAvailability === "unknown" || !libraryScopeReady || isDeletingFiles) return null;

  if (isScanError || libraryAvailability === "unavailable") {
    if (!libraryAffected) return null;
    return { tone: "warn", kind: "unavailable", message: i18n.t("pages.completionCleanup.libraryUnavailable") };
  }

  if (linkedFolder?.isAmbiguous) return {
    tone: "warn", kind: "ambiguous", message: i18n.t("pages.completionCleanup.ambiguousMsg"), actionLabel: i18n.t("pages.completionCleanup.ambiguousAction"),
  };

  if (calculateUserStatus(anime) === "COMPLETED") {
    const cycle = anime.completionCleanup;
    if (!cycle || cycle.resolution !== "pending") return null;
    if (!hasDeletableFiles) return null;

    const normalizedPreference = normalizeCompletionCleanupPrompt(preference);
    if (normalizedPreference === "never") return null;
    if (normalizedPreference === "manual" && cycle.source !== "manual") return null;

    return {
      tone: "info",
      kind: "completion_cleanup",
      message: i18n.t("pages.completionCleanup.completedMsg"),
      description: i18n.t("pages.completionCleanup.completedDesc"),
    };
  }

  if (anime.autoLinkDisabled) {
    return {
      tone: "info",
      message: i18n.t("pages.completionCleanup.autoLinkDisabledMsg"),
      actionLabel: i18n.t("pages.completionCleanup.linkFolderAction"),
    };
  }

  if (hasLocalFiles) return null;

  if (
    libraryAvailability === "available" &&
    linkedFolderName &&
    (!linkedFolder || linkedFolder.isMissing)
  ) {
    return {
      tone: "warn",
      kind: "missing",
      message: i18n.t("pages.completionCleanup.missingMsg", { folder: anime.folderName }),
    };
  }

  if (
    libraryAvailability === "available" &&
    linkedFolderName &&
    linkedFolder &&
    !linkedFolder.isMissing &&
    isEmptyFolder(linkedFolder)
  ) {
    return {
      tone: "info",
      kind: "empty",
      message: i18n.t("pages.completionCleanup.emptyMsg"),
      actionLabel: i18n.t("pages.completionCleanup.reviewLinkedAction"),
    };
  }

  if (libraryAvailability === "unknown") return null;

  if (folders.length > 1) {
    return {
      tone: "info",
      message: i18n.t("pages.completionCleanup.multipleMsg"),
      actionLabel: i18n.t("pages.completionCleanup.linkFolderAction"),
    };
  }

  if (suggestedFolder || folders.length === 1) {
    return {
      tone: "info",
      message: i18n.t("pages.completionCleanup.suggestedMsg", {
        folder: resolveSuggestedFolderLabel(suggestedFolder, suggestedFolderLabel, folders),
      }),
      actionLabel: i18n.t("pages.completionCleanup.reviewSuggestionAction"),
    };
  }

  if (anime.rejectedSuggestion?.folderName && !anime.folderName) {
    return {
      tone: "info",
      message: i18n.t("pages.completionCleanup.rejectedMsg"),
      actionLabel: i18n.t("pages.completionCleanup.linkFolderAction"),
    };
  }

  if (!anime.folderName) {
    return {
      tone: "info",
      message: i18n.t("pages.completionCleanup.noLinkedFilesMsg"),
      actionLabel: i18n.t("pages.completionCleanup.linkFolderAction"),
    };
  }

  return null;
}
