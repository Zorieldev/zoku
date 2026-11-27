import i18n from '../i18n';
import { STRIPPABLE_VIDEO_EXTENSIONS } from '../constants';
import { resolveAnimeMalId } from './animeEntry';
import { normalizeForSearch, extractBaseTitle } from './titleIdentity';

const escapedVideoExts = STRIPPABLE_VIDEO_EXTENSIONS.map((ext) =>
  ext.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
);
const ALIAS_VIDEO_EXT_PATTERN = new RegExp(`\\.(?:${escapedVideoExts.join('|')})$`, 'i');

export function cleanDiskAlias(value) {
  return String(value || '').trim().replace(/^["']+|["']+$/g, '').replace(ALIAS_VIDEO_EXT_PATTERN, '').replace(/\s+/g, ' ').trim();
}

export function normalizeDiskAlias(value) {
  return normalizeForSearch(cleanDiskAlias(value));
}

export function diskAliasKeys(value) {
  const clean = cleanDiskAlias(value);
  return [...new Set([normalizeDiskAlias(clean), normalizeDiskAlias(extractBaseTitle(clean))].filter(Boolean))];
}

export function getDiskAliases(anime = {}) {
  return Array.isArray(anime.diskAliases) ? anime.diskAliases : anime.diskAlias ? [anime.diskAlias] : [];
}

export function buildAliasOwners(myAnimes = {}) {
  const owners = new Map();
  for (const [id, anime] of Object.entries(myAnimes)) {
    for (const alias of getDiskAliases(anime)) {
      for (const key of diskAliasKeys(alias)) {
        if (!owners.has(key)) owners.set(key, new Map());
        owners.get(key).set(String(resolveAnimeMalId(anime) ?? id), anime);
      }
    }
  }
  return owners;
}

export function findAliasConflict(aliases, myAnimes, animeId, owners = buildAliasOwners(myAnimes)) {
  for (const alias of aliases) {
    for (const key of diskAliasKeys(alias)) {
      for (const [id, anime] of owners.get(key) || []) {
        if (id !== String(animeId)) return { alias, animeId: id, title: anime.title || anime.title_english || id };
      }
    }
  }
  return null;
}

export function validateDiskAliases(aliases, myAnimes, animeId) {
  const clean = [...new Map(aliases.map(cleanDiskAlias).filter(Boolean).map(alias => [normalizeDiskAlias(alias), alias])).values()];
  if (clean.some(alias => alias.length < 2 || !normalizeDiskAlias(alias))) throw new Error(i18n.t('errors.diskAliases.minChars'));
  const conflict = findAliasConflict(clean, myAnimes, animeId);
  if (conflict) throw new Error(i18n.t('errors.diskAliases.conflict', { alias: conflict.alias, title: conflict.title }));
  return clean;
}

export function appendAvailableAlias(aliases, alias, myAnimes, animeId, owners) {
  const clean = cleanDiskAlias(alias);
  const key = normalizeDiskAlias(clean);
  if (!clean || aliases.some(item => normalizeDiskAlias(item) === key) || findAliasConflict([clean], myAnimes, animeId, owners)) return aliases;
  return [...aliases, clean];
}
