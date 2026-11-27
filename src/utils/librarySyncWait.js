const DEFAULT_WAIT_MS = 12000;

// Sigue al escaneo de reemplazo en curso en lugar de iniciar escaneos competidores.
export async function waitForLibrarySync({ initialRun, getLatestRun, restart, isCurrent, timeoutMs = DEFAULT_WAIT_MS }) {
  const deadline = Date.now() + timeoutMs;
  let run = initialRun;
  while (isCurrent()) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return { status: 'pending', reason: 'busy' };
    let timer;
    let result;
    try {
      result = await Promise.race([
        run.promise,
        ...(run.replaced ? [run.replaced.then(() => ({ status: 'superseded' }))] : []),
        new Promise(resolve => { timer = setTimeout(() => resolve({ status: 'pending', reason: 'busy' }), remaining); }),
      ]);
    } finally { clearTimeout(timer); }
    if (!isCurrent()) return { status: 'superseded' };
    // Comprobar la ejecución más reciente aunque esta haya terminado justo antes de ser reemplazada.
    const latest = getLatestRun();
    if (latest && latest !== run) { run = latest; continue; }
    if (result.status !== 'superseded') return result;
    // Permite que el estado confirmado y los cambios de alcance lleguen a React antes de reescanear.
    await new Promise(resolve => setTimeout(resolve, 0));
    if (!isCurrent()) return { status: 'superseded' };
    const replacement = getLatestRun();
    run = replacement && replacement !== run ? replacement : restart();
  }
  return { status: 'superseded' };
}
