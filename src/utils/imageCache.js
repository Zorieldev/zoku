/**
 * Caché y resolución unificada de imágenes (coverImage / bannerImage) en RAM.
 * Prioriza retener los banners de las series en `myAnimes` y mantiene un pool
 * LRU acotado para series visitadas fuera de la biblioteca.
 */

const PERSISTENT_CACHE_LIMIT = 40;
const TRANSIENT_CACHE_LIMIT = 8;
const INITIAL_WARM_LIMIT = 4;

const persistentCache = new Map();
const transientCache = new Map();
let trackedLibraryEntries = new Map();
let hasInitializedLibrarySync = false;

export function resolveCoverImage(anime = {}) {
  return (
    anime?.images?.jpg?.large_image_url ||
    anime?.images?.jpg?.image_url ||
    anime?.coverImage ||
    ""
  );
}

export function resolveBannerImage(anime = {}) {
  const raw = typeof anime?.bannerImage === "string" ? anime.bannerImage.trim() : "";
  return raw || null;
}

function normalizeImageUrl(url) {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  return trimmed || null;
}

function clearEntryHandlers(entry) {
  if (!entry?.img) return;
  entry.img.onload = null;
  entry.img.onerror = null;
}

function touchLruEntry(cacheMap, url, entry, limit) {
  if (cacheMap.has(url)) {
    cacheMap.delete(url);
  }
  cacheMap.set(url, entry);

  while (cacheMap.size > limit) {
    const oldestKey = cacheMap.keys().next().value;
    if (oldestKey === undefined) break;
    const removed = cacheMap.get(oldestKey);
    cacheMap.delete(oldestKey);
    clearEntryHandlers(removed);
  }
}

function createDecodedImageEntry(url, onError) {
  if (typeof Image !== "function") {
    return { url, img: null };
  }

  const img = new Image();
  img.decoding = "async";
  img.onerror = () => onError(url, img);
  img.src = url;

  if (typeof img.decode === "function") {
    Promise.resolve(img.decode()).catch(() => {});
  }

  return { url, img };
}

function removeIfMatchingImage(cacheMap, url, img) {
  const current = cacheMap.get(url);
  if (!current || current.img !== img) return;
  clearEntryHandlers(current);
  cacheMap.delete(url);
}

/**
 * Pre-carga y decodifica en RAM la URL de una imagen.
 * @param {string|null|undefined} url
 * @param {{ persistent?: boolean }} [options]
 * @returns {{ url: string, img: HTMLImageElement|null } | null}
 */
export function preloadImageUrl(url, { persistent = false } = {}) {
  const normalized = normalizeImageUrl(url);
  if (!normalized) return null;

  if (persistent) {
    if (persistentCache.has(normalized)) {
      const existing = persistentCache.get(normalized);
      touchLruEntry(persistentCache, normalized, existing, PERSISTENT_CACHE_LIMIT);
      return existing;
    }

    if (transientCache.has(normalized)) {
      const promoted = transientCache.get(normalized);
      transientCache.delete(normalized);
      touchLruEntry(persistentCache, normalized, promoted, PERSISTENT_CACHE_LIMIT);
      return promoted;
    }

    const created = createDecodedImageEntry(normalized, (failedUrl, img) => {
      removeIfMatchingImage(persistentCache, failedUrl, img);
    });
    touchLruEntry(persistentCache, normalized, created, PERSISTENT_CACHE_LIMIT);
    return created;
  }

  if (persistentCache.has(normalized)) {
    const existing = persistentCache.get(normalized);
    touchLruEntry(persistentCache, normalized, existing, PERSISTENT_CACHE_LIMIT);
    return existing;
  }

  if (transientCache.has(normalized)) {
    const existing = transientCache.get(normalized);
    touchLruEntry(transientCache, normalized, existing, TRANSIENT_CACHE_LIMIT);
    return existing;
  }

  const created = createDecodedImageEntry(normalized, (failedUrl, img) => {
    removeIfMatchingImage(transientCache, failedUrl, img);
  });
  touchLruEntry(transientCache, normalized, created, TRANSIENT_CACHE_LIMIT);
  return created;
}

export function evictCachedImageUrl(url) {
  const normalized = normalizeImageUrl(url);
  if (!normalized) return;

  for (const cacheMap of [persistentCache, transientCache]) {
    if (!cacheMap.has(normalized)) continue;
    const entry = cacheMap.get(normalized);
    cacheMap.delete(normalized);
    clearEntryHandlers(entry);
  }
}

/**
 * Invalida la URL anterior cuando una imagen cambia en un fetch y pre-carga la nueva.
 * @param {string|null|undefined} oldUrl
 * @param {string|null|undefined} newUrl
 * @param {{ persistent?: boolean }} [options]
 * @returns {{ url: string, img: HTMLImageElement|null } | null}
 */
export function replaceCachedImageUrl(oldUrl, newUrl, options = {}) {
  const prev = normalizeImageUrl(oldUrl);
  const next = normalizeImageUrl(newUrl);

  if (prev && prev !== next) {
    evictCachedImageUrl(prev);
  }

  return next ? preloadImageUrl(next, options) : null;
}

/**
 * Sincroniza la caché persistente en RAM con `myAnimes`:
 * - Evicta URLs de portadas/banners que ya no pertenecen a la lista o cambiaron.
 * - Pre-carga banners nuevos/actualizados de la lista y calienta los más activos al inicio.
 * @param {Record<string, Object>|null|undefined} myAnimes
 */
export function syncLibraryImageCache(myAnimes) {
  const entries = myAnimes && typeof myAnimes === "object" ? Object.entries(myAnimes) : [];
  const nextEntries = new Map();
  const activeUrls = new Set();

  for (const [key, anime] of entries) {
    if (!anime || typeof anime !== "object") continue;
    const banner = resolveBannerImage(anime);
    const cover = normalizeImageUrl(resolveCoverImage(anime));
    nextEntries.set(key, {
      banner,
      cover,
      isWatching: anime.userStatus === "WATCHING",
      updatedAt: Date.parse(anime.lastUpdated || anime.addedAt || 0) || 0,
    });
    if (banner) activeUrls.add(banner);
    if (cover) activeUrls.add(cover);
  }

  // Evictar cualquier URL previa que ya no esté referenciada por ninguna entrada de la biblioteca.
  for (const prev of trackedLibraryEntries.values()) {
    if (prev.banner && !activeUrls.has(prev.banner)) {
      evictCachedImageUrl(prev.banner);
    }
    if (prev.cover && !activeUrls.has(prev.cover)) {
      evictCachedImageUrl(prev.cover);
    }
  }

  if (!hasInitializedLibrarySync) {
    const warmCandidates = [...nextEntries.values()]
      .filter((entry) => Boolean(entry.banner))
      .sort((a, b) => {
        if (a.isWatching !== b.isWatching) return a.isWatching ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      })
      .slice(0, INITIAL_WARM_LIMIT);

    for (const candidate of warmCandidates) {
      preloadImageUrl(candidate.banner, { persistent: true });
    }
    hasInitializedLibrarySync = true;
  } else {
    for (const [key, next] of nextEntries.entries()) {
      const prev = trackedLibraryEntries.get(key);
      if (next.banner && (!prev || prev.banner !== next.banner)) {
        preloadImageUrl(next.banner, { persistent: true });
      }
    }
  }

  trackedLibraryEntries = nextEntries;
}

export function __getImageCacheSnapshotForTests() {
  return {
    persistent: [...persistentCache.keys()],
    transient: [...transientCache.keys()],
  };
}

export function __resetImageCacheForTests() {
  for (const cacheMap of [persistentCache, transientCache]) {
    for (const entry of cacheMap.values()) {
      clearEntryHandlers(entry);
    }
    cacheMap.clear();
  }
  trackedLibraryEntries = new Map();
  hasInitializedLibrarySync = false;
}
