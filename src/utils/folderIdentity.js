// Normaliza rutas locales para comparación insensible a mayúsculas, separadores y prefijos extendidos Win32.
export function normalizeComparablePath(value) {
  if (!value) return "";
  return String(value)
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/\/\?\/UNC\//i, "//")
    .replace(/^\/\/\?\//, "")
    .replace(/\/+$/, "")
    .toLowerCase();
}

export function normalizeFolderIdentity(value) {
  return String(value || "").trim().replace(/[\\/]+$/, "").toLowerCase();
}

export function normalizeLibraryRoot(value) {
  return normalizeFolderIdentity(value).replace(/\\/g, "/");
}

export function getFolderKind(folder) {
  if (folder?.isRootFile === true) return 'root';
  if (folder?.isRootFile === false) return 'directory';
  return null;
}

export function getGroupId(folder) {
  if (folder?.groupId) return folder.groupId;
  const kind = getFolderKind(folder);
  if (kind === 'directory') return `directory:${normalizeLibraryRoot(folder.physicalPath)}`;
  if (kind === 'root') return `root:${normalizeFolderIdentity(folder.folderName)}`;
  return null;
}

// Acepta el nombre por sí solo únicamente cuando identifica una única ubicación.
export function findFolderByIdentity(localFiles, name, options = {}) {
  if (!name) return null;
  const identity = normalizeFolderIdentity(name);
  const direct = localFiles?.[name];
  const matches = Object.entries(localFiles || {}).filter(([key, folder]) => {
    if (options.kind && getFolderKind(folder) && getFolderKind(folder) !== options.kind) return false;
    const owner = folder.malId ?? folder.resolvedMalId;
    if (options.animeId != null && owner != null && String(owner) !== String(options.animeId)) return false;
    return (direct?.groupId === name && key === name) || folder.groupId === name ||
      normalizeFolderIdentity(folder.folderName || key) === identity;
  });
  return matches.length === 1 ? matches[0] : null;
}
