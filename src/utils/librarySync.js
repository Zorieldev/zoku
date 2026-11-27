import { buildAliasOwners, getDiskAliases, findAliasConflict, normalizeDiskAlias } from "./diskAliases";
import { acceptSuggestedFolder, clearLinkingMetadata, syncAnimeSuggestion } from "./linkingState";
import { normalizeFolderIdentity, findFolderByIdentity, getFolderKind } from "./folderIdentity";
import { findAnimeFolderCandidates } from "../services/fileSystem";

export function hasRecentDownloadIntent(anime = {}, nowMs, windowMs) {
  if (!anime?.downloadIntentAt) return false;
  const intentAt = new Date(anime.downloadIntentAt).getTime();
  return intentAt > 0 && nowMs - intentAt <= windowMs;
}

export function buildSuggestionMap(localFiles = {}) {
  const safeLocalFiles = localFiles || {};
  return new Map(
    Object.values(safeLocalFiles)
      .filter(
        (folder) => !folder.isLinked && folder.isSuggested && folder.suggestedMalId,
      )
      .map((folder) => [String(folder.suggestedMalId), folder]),
  );
}

export function applySuggestionState(myAnimes = {}, suggestionMap, nowIso) {
  const safeMyAnimes = myAnimes || {};
  const safeSuggestionMap = suggestionMap instanceof Map ? suggestionMap : new Map();
  let changed = false;
  let nextMyAnimes = safeMyAnimes;

  // Procesar animes que están en el suggestionMap O que tienen folderName (para clearLinkingMetadata)
  const idsToProcess = new Set(safeSuggestionMap.keys());
  for (const [id, anime] of Object.entries(safeMyAnimes)) {
    if (anime?.folderName || anime?.linkSuggestion?.folderName || anime?.rejectedSuggestion) {
      idsToProcess.add(String(id));
    }
  }

  for (const id of idsToProcess) {
    const anime = nextMyAnimes[id];
    if (!anime || anime.autoLinkDisabled) continue;

    const suggestion = safeSuggestionMap.get(String(id)) || null;
    const normalizedAnime = anime.folderName
      ? clearLinkingMetadata(anime)
      : syncAnimeSuggestion(anime, suggestion);
    const currentSuggestionName = anime.linkSuggestion?.folderName || null;

    if (
      normalizedAnime.linkSuggestion?.groupId !== anime.linkSuggestion?.groupId ||
      normalizedAnime.folderName !== anime.folderName ||
      (normalizedAnime.linkSuggestion?.folderName || null) !== currentSuggestionName ||
      normalizedAnime.rejectedSuggestion !== anime.rejectedSuggestion
    ) {
      if (!changed) nextMyAnimes = { ...safeMyAnimes };
      changed = true;
      nextMyAnimes[id] = { ...normalizedAnime, lastUpdated: normalizedAnime.lastUpdated || nowIso };
    }
  }

  return { myAnimes: changed ? nextMyAnimes : safeMyAnimes, changed };
}

export function applyAutoLinkLogic(myAnimes = {}, suggestionMap, config) {
  const safeMyAnimes = myAnimes || {};
  const { nowMs, windowMs, localFiles } = config || {};
  const claims = new Map();
  const candidatesById = new Map();
  const owners = new Set(Object.values(safeMyAnimes)
    .filter((anime) => anime?.folderName && !anime.autoLinkDisabled && anime.linkedFolderKind !== 'directory')
    .map((anime) => normalizeFolderIdentity(`root:${anime.folderName}`)));

  for (const [id, anime] of Object.entries(safeMyAnimes)) {
    if (!anime || anime.folderName || anime.autoLinkDisabled || !localFiles ||
        !hasRecentDownloadIntent(anime, nowMs, windowMs)) continue;
    const intentAt = new Date(anime.downloadIntentAt).getTime();
    const candidates = findAnimeFolderCandidates(anime, localFiles, { onlyWithFiles: true }).filter(
      ([, folder]) => normalizeFolderIdentity(anime.rejectedSuggestion?.folderName) !== normalizeFolderIdentity(folder.folderName),
    );
    if (candidates.length !== 1) continue;
    const [name, folder] = candidates[0];
    if (folder.isRootFile !== true || !(folder.files || []).some((file) => {
      const modifiedAtMs = Number(file.modifiedAtMs || 0);
      return modifiedAtMs > 0 && modifiedAtMs >= intentAt - 30000;
    })) continue;
    const key = normalizeFolderIdentity(folder.groupId || `root:${folder.folderName || name}`);
    candidatesById.set(id, folder);
    claims.set(key, (claims.get(key) || 0) + 1);
  }

  let nextMyAnimes = safeMyAnimes;
  let aliasOwners;
  for (const [id, folder] of candidatesById) {
    const name = folder.groupId || folder.folderName;
    const key = normalizeFolderIdentity(folder.groupId || `root:${folder.folderName || ''}`);
    if (!name || owners.has(key) || claims.get(key) !== 1) continue;
    aliasOwners ??= buildAliasOwners(safeMyAnimes);
    if (nextMyAnimes === safeMyAnimes) nextMyAnimes = { ...safeMyAnimes };
    nextMyAnimes[id] = acceptSuggestedFolder(safeMyAnimes[id], folder, { myAnimes: safeMyAnimes, aliasOwners });
  }
  return { myAnimes: nextMyAnimes, changed: nextMyAnimes !== safeMyAnimes };
}

export function cleanupStaleIntents(localFiles = {}, myAnimes = {}, config) {
  const safeLocalFiles = localFiles || {};
  const safeMyAnimes = myAnimes || {};
  const {
    nowMs,
    folderHasActiveDownload = () => false,
    folderHasTempDownloadFile = () => false,
    nowIso,
  } = config || {};
  let nextMyAnimes = safeMyAnimes;
  for (const [id, anime] of Object.entries(safeMyAnimes)) {
    if (!anime?.downloadIntentAt || !anime?.folderName) continue;
    const linkedFolder = findFolderByIdentity(safeLocalFiles, anime.folderName, { kind: anime.linkedFolderKind, animeId: anime.malId })?.[1];
    if (!linkedFolder) continue;
    const shouldKeep = anime.downloadTrackingMode === "temp"
      ? folderHasTempDownloadFile(linkedFolder)
      : folderHasActiveDownload(linkedFolder, anime.downloadIntentAt, nowMs);
    if (shouldKeep) continue;
    if (nextMyAnimes === safeMyAnimes) nextMyAnimes = { ...safeMyAnimes };
    nextMyAnimes[id] = { ...anime, downloadIntentAt: null, downloadTrackingMode: null, lastUpdated: nowIso };
  }
  return { myAnimes: nextMyAnimes, changed: nextMyAnimes !== safeMyAnimes };
}

export function updateTrackingModes(localFiles = {}, myAnimes = {}, config) {
  const safeLocalFiles = localFiles || {};
  const safeMyAnimes = myAnimes || {};
  const { folderHasTempDownloadFile = () => false, nowIso } = config || {};
  let nextMyAnimes = safeMyAnimes;
  for (const [id, anime] of Object.entries(safeMyAnimes)) {
    if (!anime?.downloadIntentAt || !anime?.folderName) continue;
    const linkedFolder = findFolderByIdentity(safeLocalFiles, anime.folderName, { kind: anime.linkedFolderKind, animeId: anime.malId })?.[1];
    if (!linkedFolder) continue;
    const inferredMode = folderHasTempDownloadFile(linkedFolder) ? "temp" : "direct";
    if (inferredMode === (anime.downloadTrackingMode || null)) continue;
    if (nextMyAnimes === safeMyAnimes) nextMyAnimes = { ...safeMyAnimes };
    nextMyAnimes[id] = { ...anime, downloadTrackingMode: inferredMode, lastUpdated: nowIso };
  }
  return { myAnimes: nextMyAnimes, changed: nextMyAnimes !== safeMyAnimes };
}

export function mergeLibraryAnimeUpdates(latestMyAnimes = {}, originalMyAnimes = {}, reconciledMyAnimes = {}) {
  const safeLatestMyAnimes = latestMyAnimes || {};
  const safeOriginalMyAnimes = originalMyAnimes || {};
  const safeReconciledMyAnimes = reconciledMyAnimes || {};
  let nextMyAnimes = safeLatestMyAnimes;
  let aliasOwners;
  let changed = false;

  Object.keys(safeReconciledMyAnimes).forEach((id) => {
    const originalAnime = safeOriginalMyAnimes[id];
    const reconciledAnime = safeReconciledMyAnimes[id];
    const latestAnime = safeLatestMyAnimes[id];

    // Si la serie existía originalmente pero ya no existe en latest (el usuario la eliminó mientras corría el sync),
    // se respeta la eliminación y no se resucita.
    if (originalAnime && !latestAnime) {
      return;
    }

    if (!reconciledAnime) {
      return;
    }

    if (!originalAnime) {
      if (!latestAnime) {
        if (!changed) nextMyAnimes = { ...safeLatestMyAnimes };
        nextMyAnimes[id] = reconciledAnime; changed = true; aliasOwners = null;
      }
      return;
    }

    if (!latestAnime || latestAnime !== originalAnime || reconciledAnime === originalAnime) return;

    if (reconciledAnime.folderName && reconciledAnime.folderName !== originalAnime.folderName && (
      findAliasConflict([reconciledAnime.folderName], nextMyAnimes, id, aliasOwners ??= buildAliasOwners(nextMyAnimes)) ||
      Object.entries(nextMyAnimes).some(([otherId, other]) => otherId !== id && !other.autoLinkDisabled &&
        normalizeFolderIdentity(other.folderName) === normalizeFolderIdentity(reconciledAnime.folderName) &&
        (!other.linkedFolderKind || other.linkedFolderKind === reconciledAnime.linkedFolderKind))
    )) return;

    const changedFields = Object.keys(reconciledAnime).filter(
      (field) => reconciledAnime[field] !== originalAnime[field],
    );
    if (changedFields.length === 0) return;

    if (!changed) nextMyAnimes = { ...safeLatestMyAnimes };
    changed = true;
    nextMyAnimes[id] = { ...latestAnime };
    changedFields.forEach((field) => {
      nextMyAnimes[id][field] = reconciledAnime[field];
    });
    if (changedFields.includes('diskAliases') || changedFields.includes('diskAlias')) {
      const previousKeys = new Set(getDiskAliases(originalAnime).map(normalizeDiskAlias));
      const aliases = getDiskAliases(reconciledAnime).filter(alias => previousKeys.has(normalizeDiskAlias(alias)) || !findAliasConflict([alias], nextMyAnimes, id, aliasOwners ??= buildAliasOwners(nextMyAnimes)));
      nextMyAnimes[id].diskAliases = aliases;
      nextMyAnimes[id].diskAlias = aliases[0] || null;
      aliasOwners = null;
    }
  });

  return changed ? nextMyAnimes : safeLatestMyAnimes;
}

export function inferLinkedFolderKinds(myAnimes, localFiles) {
  let next = myAnimes;
  for (const [id, anime] of Object.entries(myAnimes || {})) {
    if (!anime.folderName || anime.autoLinkDisabled || anime.linkedFolderKind) continue;
    const folder = findFolderByIdentity(localFiles, anime.folderName, { animeId: anime.malId })?.[1];
    const kind = getFolderKind(folder);
    if (!kind || folder.isMissing || folder.isAmbiguous) continue;
    if (next === myAnimes) next = { ...myAnimes };
    next[id] = { ...anime, linkedFolderKind: kind };
  }
  return next;
}
