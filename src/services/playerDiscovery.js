import { invoke, isTauri } from "@tauri-apps/api/core";

function normalizeDiscoveredPlayer(result) {
  if (!result?.executablePath) return null;

  return {
    key: result.key || "other",
    executablePath: result.executablePath,
    processName: result.processName || "",
    displayName: result.displayName || "",
    source: "detected",
  };
}

export async function detectInstalledPlayers() {
  if (!isTauri()) return [];

  const result = await invoke("detect_installed_players");
  if (!Array.isArray(result)) return [];
  return result.map(normalizeDiscoveredPlayer).filter(Boolean);
}
