import { isAnimeActivelyAiring } from "./airingStatus";

/**
 * Normaliza un total de episodios al contrato existente (episodes || totalEpisodes),
 * aceptando solo enteros positivos conocidos. Cualquier otro valor se trata como 0.
 */
function normalizeKnownTotal(value) {
  const total = Number(value);
  return Number.isSafeInteger(total) && total > 0 ? total : 0;
}

function resolveAnimeTotal(anime) {
  return normalizeKnownTotal(Number(anime?.episodes) || Number(anime?.totalEpisodes));
}

/**
 * Comprueba cobertura real de episodios vistos: TODO el rango 1..N (o 0..N-1 en
 * almacenamiento zero-based) debe estar presente, sin huecos.
 *
 * - Duplicados, NaN, fracciones, negativos o episodios extra no rellenan huecos:
 *   extras sí se permiten (p. ej. 0 junto a 1..N), pero nunca sustituyen un faltante.
 * - El conjunto exacto 0..N-1 mantiene la compatibilidad zero-based ya testeada;
 *   la sola presencia del episodio 0 no alcanza y el conjunto debe tener
 *   exactamente `total` elementos (extras invalidan la lectura zero-based).
 *
 * @param {Object} anime - Anime con watchedEpisodes.
 * @param {number} [totalEpisodes] - Total ya resuelto (p. ej. getAnimeTotalEpisodes).
 * @returns {boolean} true solo si la cobertura 1..N o 0..N-1 es completa.
 */
export function hasWatchedAllEpisodes(anime, totalEpisodes) {
  if (!anime) return false;

  const total =
    totalEpisodes === undefined || totalEpisodes === null
      ? resolveAnimeTotal(anime)
      : normalizeKnownTotal(totalEpisodes);
  if (total <= 0) return false;

  const watchedEpisodes = Array.isArray(anime.watchedEpisodes) ? anime.watchedEpisodes : [];
  const watchedSet = new Set();
  for (const value of watchedEpisodes) {
    if (Number.isSafeInteger(value) && value >= 0) watchedSet.add(value);
  }

  const coversRange = (start) => {
    for (let episode = start; episode < start + total; episode += 1) {
      if (!watchedSet.has(episode)) return false;
    }
    return true;
  };

  return coversRange(1) || (watchedSet.size === total && coversRange(0));
}

/**
 * Calcula el estado de un anime basado en progreso fáctico y selecciones manuales del usuario.
 *
 * Reglas fácticas:
 * - COMPLETADO: Cobertura real 1..N (o 0..N-1) de episodios vistos (y sin emisión futura) en series FINALIZADAS.
 * - PAUSADO / ABANDONADO: Solo si el usuario lo estableció manualmente en userStatus.
 * - PENDIENTE: 0 episodios vistos (salvo si tiene estado manual).
 * - VIENDO: Al menos 1 episodio visto o en emisión activa.
 */
export function calculateUserStatus(anime) {
  if (!anime) return "PLAN_TO_WATCH";

  const isAiring = isAnimeActivelyAiring(anime);

  const watchedEpisodes = Array.isArray(anime.watchedEpisodes)
    ? [...new Set(anime.watchedEpisodes.filter(Number.isFinite))]
    : [];
  const watchedCount = watchedEpisodes.length;
  const total = resolveAnimeTotal(anime);
  const hasWatchedAll = hasWatchedAllEpisodes(anime, total);

  // 1. COMPLETADO: Solo si NO está en emisión activa, total > 0, cubrió TODOS los episodios y no hay emisión futura
  if (!isAiring && total > 0 && hasWatchedAll && !anime.nextAiringEpisode) {
    return "COMPLETED";
  }

  // Respetar estado manual si el usuario seleccionó explícitamente PAUSED o DROPPED
  if (anime.userStatus === "PAUSED" || anime.userStatus === "DROPPED") {
    return anime.userStatus;
  }

  if (anime.userStatus === "COMPLETED" && !isAiring) {
    if (total === 0 || hasWatchedAll) {
      return "COMPLETED";
    }
  }

  // 2. PENDIENTE: Si no ha visto ningún episodio
  if (watchedCount === 0) {
    return "PLAN_TO_WATCH";
  }

  // 3. VIENDO: Si tiene episodios vistos y no está pausado/abandonado
  return "WATCHING";
}
