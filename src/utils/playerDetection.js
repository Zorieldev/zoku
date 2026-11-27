import i18n from "../i18n";

export const SUPPORTED_PLAYER_CATALOG = [
  {
    key: "mpv",
    name: "MPV",
    label: "MPV",
    tagKey: "welcome.players.mpvTag",
    officialUrl: "https://mpv.io/installation/",
    hasTelemetry: true,
  },
  {
    key: "mpc",
    name: "MPC-HC / MPC-BE",
    label: "MPC-HC / MPC-BE",
    tagKey: "welcome.players.mpcTag",
    officialUrl: "https://github.com/clsid2/mpc-hc/releases",
    hasTelemetry: true,
  },
];

export const GUIDED_PLAYER_OPTIONS = [
  ...SUPPORTED_PLAYER_CATALOG.map(({ key, label, hasTelemetry }) => ({
    key,
    label,
    hasTelemetry,
  })),
  { key: "other", label: "Otro", hasTelemetry: false },
];

export const PLAYER_PROCESS_ALIASES = {
  mpv: ["mpv"],
  vlc: ["vlc"],
  mpc: ["mpc-hc64", "mpc-hc", "mpc-be64", "mpc-be"],
  potplayer: ["potplayermini64", "potplayermini", "potplayer"],
};

const KNOWN_PLAYER_LABELS = {
  mpv: "MPV",
  mpc: "MPC-HC / MPC-BE",
  vlc: "VLC",
  potplayer: "PotPlayer",
};

const GENERIC_OTHER_NAMES = new Set(["otro", "other", "otro (.exe)", "other (.exe)"]);

function isGenericOtherPlayerName(name) {
  return GENERIC_OTHER_NAMES.has(String(name || "").trim().toLowerCase());
}

export function isSupportedTelemetryPlayer(key) {
  const normalized = normalizePlayerKey(key);
  return normalized === "mpv" || normalized === "mpc";
}

export function normalizePlayerProcessName(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\.exe$/i, "");
}

export function normalizePlayerExecutablePath(path) {
  return String(path || "").trim().replace(/\//g, "\\");
}

export function normalizePlayerKey(key) {
  const normalized = String(key || "")
    .trim()
    .toLowerCase();

  if (normalized === "mpc-hc" || normalized === "mpc-be") return "mpc";
  if (normalized === "mpv" || normalized === "mpc" || normalized === "vlc" || normalized === "potplayer") {
    return normalized;
  }
  return "other";
}

export function getPlayerLabel(key, t = i18n.t.bind(i18n)) {
  const normalized = normalizePlayerKey(key);
  return KNOWN_PLAYER_LABELS[normalized] || t("common.otherPlayer", { defaultValue: "Otro" });
}

function extractExecutableLabel(playerConfig) {
  const pathStem = String(playerConfig?.executablePath || "")
    .trim()
    .split(/[\\/]/)
    .pop()
    ?.replace(/\.exe$/i, "")
    .trim();
  const candidate = pathStem || String(playerConfig?.processName || "").trim();
  return candidate && !isGenericOtherPlayerName(candidate) ? candidate : "";
}

export function getOtherPlayerLabel(playerConfig) {
  if (!playerConfig) return "";
  const normalizedKey = normalizePlayerKey(
    playerConfig.key || getPlayerKeyFromProcessName(playerConfig.processName),
  );
  if (isSupportedTelemetryPlayer(normalizedKey)) return "";

  const rawDisplay = String(playerConfig.displayName || "").trim();
  if (rawDisplay && !isGenericOtherPlayerName(rawDisplay)) {
    return rawDisplay;
  }
  if (normalizedKey === "vlc" || normalizedKey === "potplayer") {
    return KNOWN_PLAYER_LABELS[normalizedKey];
  }
  return extractExecutableLabel(playerConfig);
}

export function getPlayerDisplayName(playerConfig, t = i18n.t.bind(i18n)) {
  if (!playerConfig) return getPlayerLabel("other", t);
  const normalizedKey = normalizePlayerKey(
    playerConfig.key || getPlayerKeyFromProcessName(playerConfig.processName),
  );
  if (!isSupportedTelemetryPlayer(normalizedKey)) {
    return getOtherPlayerLabel(playerConfig) || getPlayerLabel(normalizedKey, t);
  }
  const rawDisplay = String(playerConfig.displayName || "").trim();
  if (rawDisplay && !isGenericOtherPlayerName(rawDisplay)) {
    return rawDisplay;
  }
  return getPlayerLabel(normalizedKey, t);
}

export function getPlayerKeyFromProcessName(processName) {
  const normalized = normalizePlayerProcessName(processName);
  if (!normalized) return "other";

  if (normalized === "mpv") return "mpv";
  if (normalized === "vlc") return "vlc";
  if (PLAYER_PROCESS_ALIASES.mpc.includes(normalized)) return "mpc";
  if (PLAYER_PROCESS_ALIASES.potplayer.includes(normalized)) return "potplayer";
  return "other";
}

export function getLegacyPlayerKey(player) {
  const normalized = normalizePlayerProcessName(player);
  if (!normalized) return "other";
  return getPlayerKeyFromProcessName(normalized);
}

export function buildPlayerConfig({ key: _key, executablePath, processName, displayName, source }) {
  const normalizedPath = normalizePlayerExecutablePath(executablePath);
  const normalizedProcessName = normalizePlayerProcessName(processName || normalizedPath.split(/[\\/]/).pop());
  const normalizedKey = getPlayerKeyFromProcessName(normalizedProcessName);
  const trimmedDisplay = String(displayName || "").trim();
  const resolvedDisplayName =
    trimmedDisplay && !isGenericOtherPlayerName(trimmedDisplay)
      ? trimmedDisplay
      : normalizedKey === "other"
        ? ""
        : getPlayerLabel(normalizedKey);

  return {
    key: normalizedKey,
    executablePath: normalizedPath,
    processName: normalizedProcessName,
    displayName: resolvedDisplayName,
    source: source || "manual",
  };
}

export function getOtherPlayerOptionKey(playerConfig) {
  if (!playerConfig) return "other";
  const normalized = buildPlayerConfig(playerConfig);
  if (isSupportedTelemetryPlayer(normalized.key)) return normalized.key;
  if (normalized.key === "vlc" || normalized.key === "potplayer") {
    return normalized.key;
  }
  const token =
    normalized.processName ||
    normalizePlayerExecutablePath(normalized.executablePath).toLowerCase();
  return token ? `other:${token}` : "other";
}

export function getDetectedOtherPlayerOption(playerConfig) {
  if (!isValidPlayerConfig(playerConfig)) return null;
  const normalizedConfig = buildPlayerConfig(playerConfig);
  if (isSupportedTelemetryPlayer(normalizedConfig.key)) return null;

  const label = getOtherPlayerLabel(normalizedConfig);

  if (!label || isGenericOtherPlayerName(label)) return null;

  return {
    key: getOtherPlayerOptionKey(normalizedConfig),
    label,
    playerConfig: normalizedConfig,
  };
}

export function buildInstalledOtherPlayerOptions(installedPlayers = [], configuredPlayerConfig = null) {
  const list = [];
  const seenKeys = new Set();
  const seenPaths = new Set();

  const pushOption = (rawPlayer, isDetected) => {
    const option = getDetectedOtherPlayerOption(rawPlayer);
    if (!option) return;
    const pathKey = normalizePlayerExecutablePath(option.playerConfig.executablePath).toLowerCase();
    if (seenKeys.has(option.key) || (pathKey && seenPaths.has(pathKey))) return;
    seenKeys.add(option.key);
    if (pathKey) seenPaths.add(pathKey);
    list.push({
      ...option,
      isDetected,
    });
  };

  if (Array.isArray(installedPlayers)) {
    for (const item of installedPlayers) {
      pushOption(item, true);
    }
  }

  if (configuredPlayerConfig) {
    pushOption(configuredPlayerConfig, false);
  }

  return list;
}

/**
 * Resuelve la config del reproductor desde una detección o selección manual.
 * Devuelve null si no hay ejecutable (el caller decide cómo limpiar su estado).
 */
export function resolvePlayerConfig(resolvedPlayer, source = "manual") {
  if (!resolvedPlayer?.executablePath) return null;
  return buildPlayerConfig({ ...resolvedPlayer, source });
}

export function isValidPlayerExecutablePath(executablePath) {
  return /\.exe$/i.test(String(executablePath || "").trim());
}

export function isValidPlayerConfig(playerConfig) {
  return Boolean(
    playerConfig &&
      isValidPlayerExecutablePath(playerConfig.executablePath) &&
      normalizePlayerProcessName(playerConfig.processName || playerConfig.executablePath.split(/[\\/]/).pop()),
  );
}

export function getConfiguredPlayerProcessNames(playerConfig) {
  if (!isValidPlayerConfig(playerConfig)) return [];

  const normalizedKey = normalizePlayerKey(playerConfig.key);
  const explicitProcessName = normalizePlayerProcessName(playerConfig.processName);

  if (normalizedKey === "other") {
    return explicitProcessName ? [explicitProcessName] : [];
  }

  if (normalizedKey === "mpc") {
    return [...PLAYER_PROCESS_ALIASES.mpc];
  }

  const aliases = PLAYER_PROCESS_ALIASES[normalizedKey] || [];
  if (aliases.length === 0) {
    return explicitProcessName ? [explicitProcessName] : [];
  }

  return Array.from(new Set([...aliases, explicitProcessName].filter(Boolean)));
}

export function getInitialPlayerSelection(settings) {
  if (isValidPlayerConfig(settings?.playerConfig)) {
    return normalizePlayerKey(settings.playerConfig.key || getPlayerKeyFromProcessName(settings.playerConfig.processName));
  }

  return getLegacyPlayerKey(settings?.player);
}
