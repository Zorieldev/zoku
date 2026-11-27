const SUPPORTED_TOAST_DURATIONS = [2000, 2500, 3000, 3500, 4000, 5000, 6000, 8000, 10000];

export function resolveToastDurationToken(duration, fallback = 4000) {
  const numeric = Number(duration);
  if (numeric === 0) return '0';
  const target = Number.isFinite(numeric) && numeric > 0 ? numeric : fallback;
  let best = SUPPORTED_TOAST_DURATIONS[0];
  let bestDiff = Math.abs(target - best);
  for (let i = 1; i < SUPPORTED_TOAST_DURATIONS.length; i += 1) {
    const candidate = SUPPORTED_TOAST_DURATIONS[i];
    const diff = Math.abs(target - candidate);
    if (diff < bestDiff) {
      best = candidate;
      bestDiff = diff;
    }
  }
  return String(best);
}
