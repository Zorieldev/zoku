import i18n from "../i18n";

/**
 * Utilidad canónica para evaluar el progreso, inversión de datos y estado de un anime.
 * Sirve como fuente única de verdad para determinar si una serie puede desmarcarse/eliminarse
 * instantáneamente (0 ms, sin modal) o si contiene datos de usuario que ameriten advertencia.
 */

/**
 * Determina si una entrada de anime contiene progreso, archivos locales o datos
 * personales que ameriten pedir confirmación antes de eliminarla.
 *
 * @param {Object} [entry=null] - Objeto de anime almacenado en myAnimes
 * @returns {{ hasProgress: boolean, reasons: Array<{ type: string, label: string }> }}
 */
export function getAnimeProgressDetails(entry) {
  if (!entry || typeof entry !== "object") {
    return { hasProgress: false, reasons: [] };
  }

  const reasons = [];
  const watchedCount = Array.isArray(entry.watchedEpisodes) ? entry.watchedEpisodes.length : 0;
  const lastWatched = typeof entry.lastEpisodeWatched === "number" ? entry.lastEpisodeWatched : 0;
  const totalWatched = Math.max(watchedCount, lastWatched);

  if (totalWatched > 0) {
    reasons.push({
      type: "WATCH_HISTORY",
      label: i18n.t("pages.animeProgress.watchedHistory", { count: totalWatched }),
    });
  }

  if (entry.folderName && String(entry.folderName).trim() !== "") {
    reasons.push({
      type: "LOCAL_FILES",
      label: i18n.t("pages.animeProgress.localFiles", { folder: entry.folderName }),
    });
  }

  if (entry.userStatus && entry.userStatus !== "PLAN_TO_WATCH") {
    const statusKeys = {
      WATCHING: "pages.animeProgress.statusWatching",
      COMPLETED: "pages.animeProgress.statusCompleted",
      PAUSED: "pages.animeProgress.statusPaused",
      DROPPED: "pages.animeProgress.statusDropped",
    };
    reasons.push({
      type: "STATUS",
      label: statusKeys[entry.userStatus]
        ? i18n.t(statusKeys[entry.userStatus])
        : i18n.t("pages.animeProgress.statusFallback", { status: entry.userStatus }),
    });
  }

  if (typeof entry.userScore === "number" && entry.userScore > 0) {
    reasons.push({
      type: "SCORE",
      label: i18n.t("pages.animeProgress.score", { score: entry.userScore }),
    });
  }

  const hasNotes = typeof entry.notes === "string" && entry.notes.trim() !== "";
  const hasReview = typeof entry.seriesReview === "string" && entry.seriesReview.trim() !== "";
  if (hasNotes || hasReview) {
    reasons.push({
      type: "NOTES",
      label: i18n.t("pages.animeProgress.notes"),
    });
  }

  if (entry.episodeRatings && typeof entry.episodeRatings === "object" && Object.keys(entry.episodeRatings).length > 0) {
    reasons.push({
      type: "EPISODE_RATINGS",
      label: i18n.t("pages.animeProgress.episodeRatings"),
    });
  }

  return {
    hasProgress: reasons.length > 0,
    reasons,
  };
}

/**
 * Retorna true si el anime tiene progreso o datos de usuario que justifiquen confirmación.
 * Retorna false si el anime está "virgen" (recién agregado en PLAN_TO_WATCH sin archivos ni episodios).
 *
 * @param {Object} [entry=null] - Objeto de anime
 * @returns {boolean}
 */
export function hasUserProgress(entry) {
  return getAnimeProgressDetails(entry).hasProgress;
}
