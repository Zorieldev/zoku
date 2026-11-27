/**
 * recentActivity.js
 *
 * Modelo de datos puro del registro de actividad reciente.
 * Mantiene dos historiales independientes (abiertos y disponibles), un baseline
 * del último escaneo exitoso y marcadores de vaciado manual por raíz.
 * No toca disco ni la UI: la persistencia atómica vive en el proceso nativo.
 */

import { normalizeLibraryRoot } from './folderIdentity';
import { isVideoFileName } from './fileParsing';

export const RECENT_ACTIVITY_VERSION = 1;
export const MAX_RECENT_ENTRIES = 50;
export const MAX_BASELINE_ENTRIES = 100000;
export const MAX_CLEARED_KEYS = 50;
export const MAX_PATH_UTF16 = 32767;
export const MAX_DOCUMENT_BYTES = 32 * 1024 * 1024;

const ACTIVITY_TYPES = ['opened', 'available'];

const textEncoder = typeof TextEncoder === 'function' ? new TextEncoder() : null;

function utf8ByteLength(value) {
  const text = String(value ?? '');
  if (textEncoder) return textEncoder.encode(text).length;
  return encodeURIComponent(text).replace(/%[0-9A-F]{2}/g, '_').length;
}

function toSlashPath(value) {
  return String(value ?? '').replace(/\\/g, '/');
}

/**
 * Normaliza una raíz de biblioteca aplicando la misma identidad que normalizeLibraryRoot.
 */
export function normalizeActivityRoot(root) {
  return normalizeLibraryRoot(root);
}

function normalizePathForIdentity(value) {
  const text = toSlashPath(String(value ?? '').trim());
  if (!text || text.includes('\0')) return '';
  const collapsed = text.replace(/\/{2,}/g, '/');
  // Conservar la identidad UNC (//servidor/recurso) tras colapsar separadores repetidos.
  const withUnc = text.startsWith('//') && !collapsed.startsWith('//') ? `/${collapsed}` : collapsed;
  return withUnc.replace(/\/+$/, '').toLowerCase();
}

function baseNameOfPath(value) {
  const parts = toSlashPath(String(value ?? '').trim()).split('/');
  return parts[parts.length - 1] || '';
}

/**
 * Valida la forma canónica de una ruta relativa: sin absolutos, prefijos de unidad,
 * UNC, componentes vacíos, "." o "..".
 */
function isValidActivityRelativePath(value) {
  if (typeof value !== 'string' || !value) return false;
  if (value.length > MAX_PATH_UTF16) return false;
  if (value.includes('\0')) return false;
  if (value.includes('\\')) return false;
  if (value.startsWith('/')) return false;
  if (/^[a-zA-Z]:/.test(value)) return false;

  for (const segment of value.split('/')) {
    if (!segment || segment === '.' || segment === '..') return false;
    if (segment.includes(':')) return false;
  }

  return true;
}

/**
 * Devuelve la ruta relativa normalizada de un archivo dentro de la raíz dada,
 * o null si está fuera de la raíz o la forma relativa no es válida.
 */
export function getActivityRelativePath(root, filePath) {
  const rootKey = normalizeActivityRoot(root);
  const normalizedFile = normalizePathForIdentity(filePath);
  if (!rootKey || !normalizedFile) return null;
  if (!normalizedFile.startsWith(`${rootKey}/`)) return null;

  const relativePath = normalizedFile.slice(rootKey.length + 1);
  return isValidActivityRelativePath(relativePath) ? relativePath : null;
}

function normalizeAnimeId(value) {
  if (value == null) return null;
  const text = String(value).trim();
  return text ? text : null;
}

function normalizeEpisodeNumber(value) {
  if (value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function requireActivityTimestamp(at) {
  if (!Number.isSafeInteger(at) || at < 0) {
    throw new Error('La marca de tiempo de actividad debe ser un entero UTC en milisegundos.');
  }
  return at;
}

function activityEntryKey(entry) {
  const rootKey = normalizeActivityRoot(entry?.rootKey);
  const relativePath = toSlashPath(entry?.relativePath).toLowerCase();
  return `${rootKey}\u0000${relativePath}`;
}

function activityInventoryKey(relativePath) {
  return toSlashPath(relativePath).toLowerCase();
}

function sortActivityEntries(entries) {
  return [...entries].sort((first, second) => {
    if (second.at !== first.at) return second.at - first.at;
    const firstKey = activityEntryKey(first);
    const secondKey = activityEntryKey(second);
    if (firstKey === secondKey) return 0;
    return firstKey < secondKey ? -1 : 1;
  });
}

function dedupeActivityEntries(entries) {
  const seen = new Set();
  const result = [];
  for (const entry of entries) {
    const key = activityEntryKey(entry);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(entry);
  }
  return result;
}

function capActivityEntries(entries) {
  return dedupeActivityEntries(sortActivityEntries(entries)).slice(0, MAX_RECENT_ENTRIES);
}

function capClearedKeys(keys) {
  const unique = [];
  for (const key of keys) {
    if (!unique.includes(key)) unique.push(key);
  }
  return unique.slice(-MAX_CLEARED_KEYS);
}

function sameDocument(first, second) {
  return JSON.stringify(first) === JSON.stringify(second);
}

function fail(message) {
  throw new Error(message);
}

function validateEntryList(entries, label) {
  if (!Array.isArray(entries)) {
    fail(`El historial "${label}" de actividad reciente no es una lista.`);
  }
  if (entries.length > MAX_RECENT_ENTRIES) {
    fail(`El historial "${label}" de actividad reciente supera el limite de ${MAX_RECENT_ENTRIES} entradas.`);
  }
  entries.forEach((entry, index) => validateActivityEntry(entry, `${label}[${index}]`));
}

function validateRootKey(value, label) {
  if (typeof value !== 'string' || !value.trim()) {
    fail(`La raiz de actividad "${label}" no es valida.`);
  }
  if (value.includes('\0')) {
    fail(`La raiz de actividad "${label}" contiene caracteres invalidos.`);
  }
  if (value.length > MAX_PATH_UTF16) {
    fail(`La raiz de actividad "${label}" supera la longitud maxima permitida.`);
  }
}

function validateActivityEntry(entry, label) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    fail(`La entrada de actividad "${label}" no es un objeto valido.`);
  }
  validateRootKey(entry.rootKey, label);
  if (!isValidActivityRelativePath(entry.relativePath)) {
    fail(`La ruta relativa de actividad "${label}" no es valida.`);
  }
  if (typeof entry.fileName !== 'string' || !entry.fileName.trim()) {
    fail(`El nombre de archivo de actividad "${label}" no es valido.`);
  }
  if (entry.fileName.length > MAX_PATH_UTF16 || entry.fileName.includes('\0')) {
    fail(`El nombre de archivo de actividad "${label}" no es valido.`);
  }
  if (entry.fileName.includes('/') || entry.fileName.includes('\\')) {
    fail(`El nombre de archivo de actividad "${label}" no puede contener separadores.`);
  }
  if (!Number.isSafeInteger(entry.at) || entry.at < 0) {
    fail(`La marca de tiempo de actividad "${label}" no es valida.`);
  }
  if (entry.animeId != null) {
    if (typeof entry.animeId !== 'string' || !entry.animeId.trim() || entry.animeId.includes('\0')) {
      fail(`El identificador de anime de actividad "${label}" no es valido.`);
    }
  }
  if (entry.episodeNumber != null) {
    if (typeof entry.episodeNumber !== 'number' || !Number.isFinite(entry.episodeNumber) || entry.episodeNumber < 0) {
      fail(`El numero de episodio de actividad "${label}" no es valido.`);
    }
  }
}

function validateBaseline(baseline) {
  if (baseline == null) return;
  if (typeof baseline !== 'object' || Array.isArray(baseline)) {
    fail('El baseline de actividad reciente no es valido.');
  }
  validateRootKey(baseline.rootKey, 'baseline');
  if (!Array.isArray(baseline.files)) {
    fail('El inventario del baseline de actividad reciente no es una lista.');
  }
  if (baseline.files.length > MAX_BASELINE_ENTRIES) {
    fail(`El inventario del baseline supera el limite de ${MAX_BASELINE_ENTRIES} archivos.`);
  }
  baseline.files.forEach((file, index) => {
    if (!file || typeof file !== 'object' || Array.isArray(file)) {
      fail(`El inventario del baseline contiene una entrada invalida en la posicion ${index}.`);
    }
    if (!isValidActivityRelativePath(file.relativePath)) {
      fail(`El inventario del baseline contiene una ruta relativa invalida en la posicion ${index}.`);
    }
    if (typeof file.ready !== 'boolean') {
      fail(`El inventario del baseline contiene un estado invalido en la posicion ${index}.`);
    }
  });
}

function validateClearedList(keys, label) {
  if (!Array.isArray(keys)) {
    fail(`La lista de vaciados "${label}" de actividad reciente no es valida.`);
  }
  if (keys.length > MAX_CLEARED_KEYS) {
    fail(`La lista de vaciados "${label}" supera el limite de ${MAX_CLEARED_KEYS} raices.`);
  }
  keys.forEach((key, index) => validateRootKey(key, `${label}[${index}]`));
}

/**
 * Valida un documento completo. Lanza un Error si la forma, la version o los
 * limites no son aceptables.
 */
export function validateRecentActivity(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    fail('El documento de actividad reciente no es un objeto valido.');
  }
  if (doc.version !== RECENT_ACTIVITY_VERSION) {
    fail(`La version ${doc.version} de actividad reciente no es compatible.`);
  }

  validateEntryList(doc.opened, 'opened');
  validateEntryList(doc.available, 'available');
  validateBaseline(doc.baseline);

  if (!doc.cleared || typeof doc.cleared !== 'object' || Array.isArray(doc.cleared)) {
    fail('Los marcadores de vaciado de actividad reciente no son validos.');
  }
  validateClearedList(doc.cleared.opened, 'opened');
  validateClearedList(doc.cleared.available, 'available');

  if (utf8ByteLength(JSON.stringify(doc)) > MAX_DOCUMENT_BYTES) {
    fail('El documento de actividad reciente supera el tamano maximo permitido.');
  }

  return doc;
}

export function emptyRecentActivity() {
  return {
    version: RECENT_ACTIVITY_VERSION,
    opened: [],
    available: [],
    baseline: null,
    cleared: { opened: [], available: [] },
  };
}

function buildActivityEntry({ rootKey, relativePath, fileName, at, animeId, episodeNumber }) {
  return {
    rootKey,
    relativePath,
    fileName,
    at,
    animeId: normalizeAnimeId(animeId),
    episodeNumber: normalizeEpisodeNumber(episodeNumber),
  };
}

function withoutClearedMarker(cleared, type, rootKey) {
  const list = cleared[type] || [];
  const next = list.filter((key) => normalizeActivityRoot(key) !== rootKey);
  if (next.length === list.length) return cleared;
  return { ...cleared, [type]: next };
}

/**
 * Registra la apertura de un archivo (historial "opened"), sin tocar el baseline.
 */
export function recordRecentOpen(
  doc,
  { root, filePath, fileName = null, animeId = null, episodeNumber = null, at } = {},
) {
  const current = validateRecentActivity(doc);
  const timestamp = requireActivityTimestamp(at);
  const rootKey = normalizeActivityRoot(root);
  const relativePath = getActivityRelativePath(root, filePath);
  if (!rootKey || !relativePath) return current;

  const fallbackName = baseNameOfPath(filePath);
  const normalizedFileName = typeof fileName === 'string' ? fileName.trim() : '';
  const validProvidedName =
    normalizedFileName &&
    !normalizedFileName.includes('/') &&
    !normalizedFileName.includes('\\') &&
    !normalizedFileName.includes('\0');
  const safeFileName = validProvidedName ? normalizedFileName : fallbackName;
  if (!safeFileName) return current;

  const entry = buildActivityEntry({
    rootKey,
    relativePath,
    fileName: safeFileName,
    at: timestamp,
    animeId,
    episodeNumber,
  });

  const key = activityEntryKey(entry);
  const remaining = current.opened.filter((existing) => activityEntryKey(existing) !== key);
  const nextOpened = capActivityEntries([entry, ...remaining]);
  const next = {
    ...current,
    opened: nextOpened,
    cleared: withoutClearedMarker(current.cleared, 'opened', rootKey),
  };

  return sameDocument(current, next) ? current : next;
}

export function isRecentActivityFileReady(file, folder) {
  if (!file || file.isDownloading) return false;
  if (folder?.isMissing || folder?.isTracking) return false;
  return isVideoFileName(file.name || file.path || '');
}

function buildActivityInventory(root, localFiles) {
  const inventory = new Map();

  for (const folder of Object.values(localFiles || {})) {
    if (!folder || typeof folder !== 'object') continue;
    const files = Array.isArray(folder.files) ? folder.files : [];

    for (const file of files) {
      const relativePath = getActivityRelativePath(root, file?.path);
      if (!relativePath) continue;
      const rawName = typeof file?.name === 'string' ? file.name.trim() : '';
      const safeName =
        rawName && !rawName.includes('/') && !rawName.includes('\\') && !rawName.includes('\0')
          ? rawName
          : baseNameOfPath(relativePath);
      inventory.set(activityInventoryKey(relativePath), {
        relativePath,
        ready: isRecentActivityFileReady(file, folder),
        fileName: safeName,
      });
    }
  }

  return [...inventory.values()].sort((first, second) =>
    first.relativePath < second.relativePath ? -1 : first.relativePath > second.relativePath ? 1 : 0,
  );
}

function sameInventory(previousFiles, nextFiles) {
  if (previousFiles.length !== nextFiles.length) return false;
  return previousFiles.every(
    (file, index) =>
      file.relativePath === nextFiles[index].relativePath && file.ready === nextFiles[index].ready,
  );
}

/**
 * Registra el resultado de un escaneo: actualiza el baseline de la raiz y emite
 * eventos "available" solo para archivos que pasaron a estar listos.
 */
export function recordRecentSnapshot(doc, { root, localFiles, at } = {}) {
  const current = validateRecentActivity(doc);
  const rootKey = normalizeActivityRoot(root);
  if (!rootKey) return current;
  const timestamp = requireActivityTimestamp(at);

  const inventory = buildActivityInventory(root, localFiles);
  const currentInventoryKeys = new Set(inventory.map((file) => activityInventoryKey(file.relativePath)));
  const prunedAvailable = current.available.filter(
    (entry) =>
      normalizeActivityRoot(entry.rootKey) !== rootKey ||
      currentInventoryKeys.has(activityInventoryKey(entry.relativePath)),
  );
  const previousBaseline = current.baseline;
  const sameRoot = Boolean(previousBaseline && normalizeActivityRoot(previousBaseline.rootKey) === rootKey);
  const previousFiles = sameRoot ? previousBaseline.files : [];

  let nextAvailable = prunedAvailable;
  let nextCleared = current.cleared;

  if (sameRoot) {
    const previousReady = new Set(
      previousFiles.filter((file) => file.ready).map((file) => activityInventoryKey(file.relativePath)),
    );
    const freshReady = inventory.filter(
      (file) => file.ready && !previousReady.has(activityInventoryKey(file.relativePath)),
    );

    if (freshReady.length > 0) {
      const events = freshReady.map((file) =>
        buildActivityEntry({
          rootKey,
          relativePath: file.relativePath,
          fileName: file.fileName,
          at: timestamp,
          animeId: null,
          episodeNumber: null,
        }),
      );
      nextAvailable = capActivityEntries([...events, ...prunedAvailable]);
      nextCleared = withoutClearedMarker(current.cleared, 'available', rootKey);
    }
  }

  const baseline = {
    rootKey,
    files: inventory.map((file) => ({ relativePath: file.relativePath, ready: file.ready })),
  };
  const baselineUnchanged = Boolean(previousBaseline) &&
    normalizeActivityRoot(previousBaseline.rootKey) === rootKey &&
    sameInventory(previousFiles, baseline.files);

  const next = {
    ...current,
    available: nextAvailable,
    baseline: baselineUnchanged ? previousBaseline : baseline,
    cleared: nextCleared,
  };

  return sameDocument(current, next) ? current : next;
}

/**
 * Elimina entradas de un historial por raiz (o por una o varias rutas relativas concretas).
 * Un vaciado completo deja marcador para no resucitar actividad en el proximo escaneo.
 */
export function removeRecentActivity(doc, { type, rootKey, relativePath = null, relativePaths = null } = {}) {
  const current = validateRecentActivity(doc);
  if (!ACTIVITY_TYPES.includes(type)) {
    fail(`El tipo de actividad "${type}" no es valido.`);
  }

  const normalizedRoot = normalizeActivityRoot(rootKey);
  if (!normalizedRoot) return { document: current, removed: 0 };

  let targetSet = null;
  if (Array.isArray(relativePaths)) {
    targetSet = new Set(
      relativePaths
        .filter((path) => typeof path === 'string' && path.length > 0)
        .map((path) => toSlashPath(path).toLowerCase()),
    );
    if (targetSet.size === 0) return { document: current, removed: 0 };
  } else if (typeof relativePath === 'string' && relativePath.length > 0) {
    targetSet = new Set([toSlashPath(relativePath).toLowerCase()]);
  }

  const records = current[type];

  const nextRecords = records.filter((entry) => {
    if (normalizeActivityRoot(entry.rootKey) !== normalizedRoot) return true;
    if (targetSet === null) return false;
    return !targetSet.has(activityInventoryKey(entry.relativePath));
  });

  const removed = records.length - nextRecords.length;
  if (removed === 0) return { document: current, removed: 0 };

  const cleared = targetSet === null
    ? { ...current.cleared, [type]: capClearedKeys([...current.cleared[type], normalizedRoot]) }
    : current.cleared;

  const next = { ...current, [type]: nextRecords, cleared };
  return { document: sameDocument(current, next) ? current : next, removed };
}

function sanitizeRestoredEntry(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  const rootKey = normalizeActivityRoot(record.rootKey);
  if (!rootKey) return null;
  if (!isValidActivityRelativePath(record.relativePath)) return null;
  if (!Number.isSafeInteger(record.at) || record.at < 0) return null;

  const providedName = typeof record.fileName === 'string' ? record.fileName.trim() : '';
  const fallbackName = baseNameOfPath(record.relativePath);
  const fileName =
    providedName && !providedName.includes('/') && !providedName.includes('\\') && !providedName.includes('\0')
      ? providedName
      : fallbackName;
  if (!fileName) return null;

  return buildActivityEntry({
    rootKey,
    relativePath: record.relativePath,
    fileName,
    at: record.at,
    animeId: record.animeId,
    episodeNumber: record.episodeNumber,
  });
}

/**
 * Restaura registros eliminados (Undo) sin desplazar filas mas nuevas ya presentes.
 */
export function restoreRecentActivity(doc, { type, records } = {}) {
  const current = validateRecentActivity(doc);
  if (!ACTIVITY_TYPES.includes(type)) {
    fail(`El tipo de actividad "${type}" no es valido.`);
  }

  const candidates = (Array.isArray(records) ? records : [])
    .map((record) => sanitizeRestoredEntry(record))
    .filter(Boolean);
  if (candidates.length === 0) return { document: current, restoredCount: 0 };

  const currentKeys = new Set(current[type].map((entry) => activityEntryKey(entry)));
  const vacant = Math.max(0, MAX_RECENT_ENTRIES - current[type].length);
  const restored = [];
  const restoredKeys = new Set();

  for (const candidate of sortActivityEntries(candidates)) {
    if (restored.length >= vacant) break;
    const key = activityEntryKey(candidate);
    if (currentKeys.has(key) || restoredKeys.has(key)) continue;
    restored.push(candidate);
    restoredKeys.add(key);
  }

  if (restored.length === 0) return { document: current, restoredCount: 0 };

  const restoredRoots = new Set(restored.map((entry) => normalizeActivityRoot(entry.rootKey)));
  const nextCleared = {
    ...current.cleared,
    [type]: current.cleared[type].filter((key) => !restoredRoots.has(normalizeActivityRoot(key))),
  };

  const next = {
    ...current,
    [type]: capActivityEntries([...current[type], ...restored]),
    cleared: nextCleared,
  };

  return {
    document: sameDocument(current, next) ? current : next,
    restoredCount: restored.length,
  };
}
