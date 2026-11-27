import { appendAvailableAlias, getDiskAliases } from "./diskAliases";
import { normalizeFolderIdentity, findFolderByIdentity, getFolderKind } from "./folderIdentity";

function buildTimestamp() {
  return new Date().toISOString();
}

export function clearLinkingMetadata(anime = {}) {
  const sourceAnime = anime ?? {};
  return {
    ...sourceAnime,
    linkSuggestion: null,
    rejectedSuggestion: null,
  };
}

export function acceptSuggestedFolder(anime = {}, folderName, options = {}) {
  const selectedFolder = typeof folderName === "object" ? folderName : options.folder;
  if (selectedFolder) folderName = selectedFolder.folderName;
  const sourceAnime = anime ?? {};
  const cleanFolderName = folderName ? String(folderName).trim().replace(/[/\\]+$/, "") : null;
  if (!cleanFolderName) return sourceAnime;
  const currentAliases = appendAvailableAlias(getDiskAliases(sourceAnime), cleanFolderName, options.myAnimes, sourceAnime.malId ?? sourceAnime.mal_id, options.aliasOwners);

  return {
    ...sourceAnime,
    folderName: cleanFolderName,
    linkedFolderKind: getFolderKind(selectedFolder) || options.kind || null,
    autoLinkDisabled: false,
    diskAliases: currentAliases,
    diskAlias: currentAliases[0] || null,
    linkSuggestion: null,
    rejectedSuggestion: null,
    lastUpdated: buildTimestamp(),
  };
}

export function isAvailableLinkFolder(folderName, animeId, localFiles, myAnimes) {
  const normalizedName = normalizeFolderIdentity(folderName);
  const match = findFolderByIdentity(localFiles, folderName);
  const folder = match?.[1];
  if (!normalizedName || !folder || folder.isTracking || folder.isMissing || folder.isLinked || !folder.files?.length) return false;
  return !Object.entries(myAnimes || {}).some(([id, anime]) =>
    String(id) !== String(animeId) && !anime?.autoLinkDisabled &&
    normalizeFolderIdentity(anime?.folderName) === normalizeFolderIdentity(folder.folderName) &&
    (!anime.linkedFolderKind || anime.linkedFolderKind === getFolderKind(folder)),
  );
}

export function rejectSuggestedFolder(anime = {}, folderName) {
  const selected = typeof folderName === "object" && folderName ? folderName : null;
  if (selected) folderName = selected.folderName;
  const sourceAnime = anime ?? {};
  return {
    ...sourceAnime,
    folderName: null,
    linkedFolderKind: null,
    linkSuggestion: null,
    rejectedSuggestion: folderName
      ? {
          folderName,
          ...(selected ? { groupId: selected.groupId, kind: getFolderKind(selected) } : {}),
          rejectedAt: buildTimestamp(),
        }
      : sourceAnime.rejectedSuggestion || null,
    lastUpdated: buildTimestamp(),
  };
}

export function unlinkAnimeFolder(anime = {}) {
  const sourceAnime = anime ?? {};
  const currentFolderName = sourceAnime.folderName || sourceAnime.linkSuggestion?.folderName || null;
  return {
    ...sourceAnime,
    folderName: null,
    linkedFolderKind: null,
    autoLinkDisabled: true,
    downloadIntentAt: null,
    downloadTrackingMode: null,
    linkSuggestion: null,
    rejectedSuggestion: currentFolderName
      ? {
          folderName: currentFolderName,
          rejectedAt: buildTimestamp(),
        }
      : sourceAnime.rejectedSuggestion || null,
    lastUpdated: buildTimestamp(),
  };
}

export function syncAnimeSuggestion(anime, suggestedFolderName = null) {
  const selected = typeof suggestedFolderName === "object" && suggestedFolderName ? suggestedFolderName : null;
  if (selected) suggestedFolderName = selected.folderName;
  if (!anime) {
    return {
      linkSuggestion: null,
      lastUpdated: buildTimestamp(),
    };
  }

  const sourceAnime = anime ?? {};
  const previousSuggestionName = sourceAnime.linkSuggestion?.folderName || null;
  const nextSuggestion = suggestedFolderName
    ? {
        folderName: suggestedFolderName,
        ...(selected ? { groupId: selected.groupId, kind: getFolderKind(selected) } : {}),
        detectedAt:
          previousSuggestionName === suggestedFolderName ? sourceAnime.linkSuggestion.detectedAt : buildTimestamp(),
      }
    : null;

  return {
    ...sourceAnime,
    linkSuggestion: sourceAnime.folderName ? null : nextSuggestion,
    lastUpdated: previousSuggestionName !== (suggestedFolderName || null) ? buildTimestamp() : sourceAnime.lastUpdated,
  };
}
