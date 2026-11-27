import { normalizeFolderIdentity, getGroupId, getFolderKind } from "./folderIdentity";

export function normalizeTrackedPath(path) {
  return String(path || "")
    .replace(/\\/g, "/")
    .replace(/\/+$/, "")
    .toLowerCase();
}

export function getRemainingTrackedFiles(localFilesSnapshot, filesToCheck) {
  const targetPaths = new Set((filesToCheck || []).map((file) => normalizeTrackedPath(file.path)).filter(Boolean));
  if (targetPaths.size === 0) return [];

  return Object.values(localFilesSnapshot || {})
    .flatMap((folder) => folder.files || [])
    .filter((file) => targetPaths.has(normalizeTrackedPath(file.path)));
}

// Incluye archivos detectados tras la confirmación, no solo las rutas iniciales.
export function getRemainingAnimeFiles(snapshot, originalFiles, linkedFolder, anime) {
  const identity = normalizeFolderIdentity(linkedFolder?.folderName || anime?.folderName);
  const physicalPath = !linkedFolder?.isRootFile ? normalizeTrackedPath(linkedFolder?.physicalPath) : '';
  const originalPaths = new Set((originalFiles || []).map((file) => normalizeTrackedPath(file.path)));
  return Object.entries(snapshot || {}).flatMap(([key, folder]) => {
    const kind = getFolderKind(linkedFolder) || anime?.linkedFolderKind;
    const sameFolder = linkedFolder?.groupId ? getGroupId(folder) === linkedFolder.groupId :
      identity && (!kind || getFolderKind(folder) === kind) && normalizeFolderIdentity(folder.folderName || key) === identity;
    return (folder.files || []).filter((file) => sameFolder || originalPaths.has(normalizeTrackedPath(file.path)) ||
      (physicalPath && normalizeTrackedPath(file.path).startsWith(`${physicalPath}/`)));
  });
}
