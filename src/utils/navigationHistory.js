const STORAGE_KEY = "zoku_last_app_route";
const STACK_STORAGE_KEY = "zoku_nav_stack_v1";
const MAX_STACK_ENTRIES = 60;

let memoryRoute = "/library";
let memoryStack = null;

function getStoredRoute() {
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      const val = window.sessionStorage.getItem(STORAGE_KEY);
      if (val) return val;
    }
  } catch {
    // Fallback silencioso si sessionStorage está restringido
  }
  return memoryRoute;
}

function setStoredRoute(route) {
  memoryRoute = route;
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      window.sessionStorage.setItem(STORAGE_KEY, route);
    }
  } catch {
    // Silencioso ante QuotaExceededError o almacenamiento inaccesible
  }
}

function loadNavigationStack() {
  if (memoryStack) return memoryStack;
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      const raw = window.sessionStorage.getItem(STACK_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          parsed &&
          Array.isArray(parsed.entries) &&
          parsed.entries.length > 0 &&
          typeof parsed.index === "number" &&
          parsed.index >= 0 &&
          parsed.index < parsed.entries.length
        ) {
          memoryStack = parsed;
          return memoryStack;
        }
      }
    }
  } catch {
    // Ignorar datos corruptos o almacenamiento inaccesible
  }
  memoryStack = { entries: [], index: -1 };
  return memoryStack;
}

function saveNavigationStack(stack) {
  memoryStack = stack;
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      window.sessionStorage.setItem(STACK_STORAGE_KEY, JSON.stringify(stack));
    }
  } catch {
    // Silencioso ante QuotaExceededError o almacenamiento inaccesible
  }
}

export function isDetailRoute(pathname) {
  return typeof pathname === "string" && (pathname === "/anime" || pathname.startsWith("/anime/"));
}

function normalizePathname(rawRoute) {
  if (typeof rawRoute !== "string") return null;
  const withoutQuery = rawRoute.split(/[?#]/)[0].trim();
  if (!withoutQuery) return null;
  return withoutQuery.length > 1 ? withoutQuery.replace(/\/+$/, "") || "/" : withoutQuery;
}

function resolveActiveSection(entries, index, location, fallbackStoredRoute = null) {
  if (Array.isArray(entries) && entries.length > 0) {
    const start = Math.min(index, entries.length - 1);
    for (let i = start; i >= 0; i -= 1) {
      const candidate = normalizePathname(entries[i]?.pathname);
      if (candidate && !isDetailRoute(candidate)) {
        return candidate;
      }
    }
  }

  const stateFrom = normalizePathname(location?.state?.from);
  if (stateFrom && !isDetailRoute(stateFrom)) {
    return stateFrom;
  }

  const stored = normalizePathname(fallbackStoredRoute ?? getStoredRoute());
  if (stored && !isDetailRoute(stored)) {
    return stored;
  }

  return "/library";
}

/**
 * Registra una ruta visitada. Solo almacena rutas principales de sección
 * que no correspondan a vistas de detalle de anime.
 * @param {string} currentPath
 */
export function recordAppNavigation(currentPath) {
  if (!currentPath || typeof currentPath !== "string") return;
  if (!isDetailRoute(currentPath)) {
    setStoredRoute(currentPath);
  }
}

function computeNavigationTransition(stack, storedRoute, location, navigationType = "POP") {
  const pathname = typeof location?.pathname === "string" && location.pathname ? location.pathname : "/";
  const search = typeof location?.search === "string" ? location.search : "";
  const key = typeof location?.key === "string" && location.key ? location.key : "default";
  const fromSidebar = Boolean(location?.state?.fromSidebar);
  const action = navigationType || "POP";

  const candidateRoute = pathname + search;
  const nextStoredRoute =
    candidateRoute && !isDetailRoute(candidateRoute) ? candidateRoute : storedRoute;

  // Arranque inicial o pila vacía
  if (stack.entries.length === 0 || stack.index < 0) {
    const fallbackRoot = !fromSidebar && isDetailRoute(pathname);
    const entry = {
      key,
      pathname,
      search,
      canGoBack: fallbackRoot,
      fallbackRoot,
      fromSidebar,
    };
    const entries = [entry];
    return {
      nextStack: { entries, index: 0 },
      nextStoredRoute,
      stackChanged: true,
      state: {
        canGoBack: entry.canGoBack,
        hasHistoryBack: false,
        activeSection: resolveActiveSection(entries, 0, location, nextStoredRoute),
      },
    };
  }

  const current = stack.entries[stack.index];

  // Idempotencia (StrictMode / re-renders en la misma ubicación)
  if (
    current &&
    current.key === key &&
    current.pathname === pathname &&
    current.search === search &&
    (action === "POP" || Boolean(current.fromSidebar) === fromSidebar)
  ) {
    return {
      nextStack: stack,
      nextStoredRoute,
      stackChanged: false,
      state: {
        canGoBack: Boolean(current.canGoBack),
        hasHistoryBack: stack.index > 0,
        activeSection: resolveActiveSection(stack.entries, stack.index, location, nextStoredRoute),
      },
    };
  }

  if (action === "POP") {
    let foundIndex = -1;
    for (let i = stack.entries.length - 1; i >= 0; i -= 1) {
      const candidate = stack.entries[i];
      if (key === "default") {
        if (candidate.key === "default" && candidate.pathname === pathname && candidate.search === search) {
          foundIndex = i;
          break;
        }
      } else if (candidate.key === key) {
        foundIndex = i;
        break;
      }
    }

    if (foundIndex >= 0) {
      const nextStack = { entries: stack.entries, index: foundIndex };
      return {
        nextStack,
        nextStoredRoute,
        stackChanged: foundIndex !== stack.index,
        state: {
          canGoBack: Boolean(nextStack.entries[foundIndex].canGoBack),
          hasHistoryBack: foundIndex > 0,
          activeSection: resolveActiveSection(nextStack.entries, foundIndex, location, nextStoredRoute),
        },
      };
    }

    // POP fuera de la ventana persistida (ej. recarga en ruta no guardada)
    const fallbackRoot = !fromSidebar && isDetailRoute(pathname);
    const entry = {
      key,
      pathname,
      search,
      canGoBack: fallbackRoot,
      fallbackRoot,
      fromSidebar,
    };
    const entries = [entry];
    return {
      nextStack: { entries, index: 0 },
      nextStoredRoute,
      stackChanged: true,
      state: {
        canGoBack: entry.canGoBack,
        hasHistoryBack: false,
        activeSection: resolveActiveSection(entries, 0, location, nextStoredRoute),
      },
    };
  }

  if (action === "REPLACE") {
    let canGoBack = Boolean(current?.canGoBack);
    let fallbackRoot = Boolean(current?.fallbackRoot);

    if (fromSidebar) {
      canGoBack = false;
      fallbackRoot = false;
    } else if (fallbackRoot && !isDetailRoute(pathname)) {
      canGoBack = false;
      fallbackRoot = false;
    }

    const nextEntries = stack.entries.slice();
    nextEntries[stack.index] = {
      key,
      pathname,
      search,
      canGoBack,
      fallbackRoot,
      fromSidebar,
    };
    return {
      nextStack: { entries: nextEntries, index: stack.index },
      nextStoredRoute,
      stackChanged: true,
      state: {
        canGoBack,
        hasHistoryBack: stack.index > 0,
        activeSection: resolveActiveSection(nextEntries, stack.index, location, nextStoredRoute),
      },
    };
  }

  const nextEntries = stack.entries.slice(0, stack.index + 1);
  const prev = nextEntries[nextEntries.length - 1];
  let canGoBack = false;

  if (fromSidebar) {
    canGoBack = false;
  } else if (prev && prev.pathname === pathname) {
    canGoBack = Boolean(prev.canGoBack);
  } else {
    canGoBack = true;
  }

  nextEntries.push({
    key,
    pathname,
    search,
    canGoBack,
    fallbackRoot: false,
    fromSidebar,
  });

  if (nextEntries.length > MAX_STACK_ENTRIES) {
    nextEntries.splice(0, nextEntries.length - MAX_STACK_ENTRIES);
  }

  const nextIndex = nextEntries.length - 1;
  return {
    nextStack: { entries: nextEntries, index: nextIndex },
    nextStoredRoute,
    stackChanged: true,
    state: {
      canGoBack,
      hasHistoryBack: nextIndex > 0,
      activeSection: resolveActiveSection(nextEntries, nextIndex, location, nextStoredRoute),
    },
  };
}

/**
 * Calcula de forma pura (sin efectos secundarios ni escrituras en storage) el estado
 * de navegación resultante para una ubicación dada. Seguro para llamar durante render.
 *
 * @param {{ key?: string, pathname?: string, search?: string, state?: any }} location
 * @param {'PUSH' | 'POP' | 'REPLACE'} [navigationType='POP']
 * @returns {{ canGoBack: boolean, hasHistoryBack: boolean, activeSection: string }}
 */
export function previewNavigationHistory(location, navigationType = "POP") {
  const stack = loadNavigationStack();
  const storedRoute = getStoredRoute();
  return computeNavigationTransition(stack, storedRoute, location, navigationType).state;
}

/**
 * Sincroniza la pila de navegación de la app con React Router y devuelve
 * si debe mostrarse el botón "Atrás" y si existe un paso real en historial.
 *
 * Regla de visibilidad:
 * - Arrancar en una raíz o pulsar un icono del Sidebar (state.fromSidebar) => oculta Atrás.
 * - Cualquier navegación a otra ruta sin venir de un icono del Sidebar => muestra Atrás.
 * - Cambios de query/filtros en el mismo pathname heredan el estado actual.
 * - REPLACE conserva el estado actual (salvo al resolver un fallback de detalle hacia una sección).
 * - POP restaura el estado exacto de la entrada destino en la pila.
 *
 * @param {{ key?: string, pathname?: string, search?: string, state?: any }} location
 * @param {'PUSH' | 'POP' | 'REPLACE'} [navigationType='POP']
 * @returns {{ canGoBack: boolean, hasHistoryBack: boolean, activeSection: string }}
 */
export function syncNavigationHistory(location, navigationType = "POP") {
  const stack = loadNavigationStack();
  const storedRoute = getStoredRoute();
  const transition = computeNavigationTransition(stack, storedRoute, location, navigationType);

  if (transition.nextStoredRoute !== storedRoute) {
    setStoredRoute(transition.nextStoredRoute);
  }
  if (transition.stackChanged) {
    saveNavigationStack(transition.nextStack);
  }

  return transition.state;
}

export function getPreviousAppRoute() {
  return getStoredRoute() || "/library";
}

export function __resetNavigationHistoryForTests() {
  memoryRoute = "/library";
  memoryStack = null;
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      window.sessionStorage.removeItem(STACK_STORAGE_KEY);
    }
  } catch {
    // sessionStorage puede no estar disponible en entornos restringidos de prueba.
  }
}
