import { invoke, isTauri } from '@tauri-apps/api/core';

export const ZOKU_RELEASES_URL = 'https://github.com/Zorieldev/zoku/releases';

export async function checkLatestRelease() {
  if (!isTauri()) return null;
  return invoke('check_latest_release');
}
