// Registra marcas de rendimiento exclusivamente en modo desarrollo.
export function markTiming(timing, stage) {
  if (!import.meta.env.DEV || !timing) return;
  try {
    const now = globalThis.performance?.now?.();
    if (Number.isFinite(now)) timing.marks[stage] = now;
  } catch {
    // El diagnóstico nunca debe afectar el flujo principal.
  }
}
