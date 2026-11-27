export const HISTORY_KEY = 'zoku.catalogSearchHistory.v1';
const LIMIT = 20;
const MAX_LENGTH = 256;
const listeners = new Set();
let snapshot;
let corruptRaw = null;
let writable = true;
let lastRemoval = null;

export function normalizeHistory(items) {
  const seen = new Set();
  return items.reduce((result, item) => {
    if (typeof item !== 'string') return result;
    const value = item.trim();
    const key = value.toLowerCase();
    if (value && value.length <= MAX_LENGTH && !seen.has(key) && result.length < LIMIT) {
      seen.add(key);
      result.push(value);
    }
    return result;
  }, []);
}

function initialize() {
  if (snapshot) return;
  let items = [];
  let unavailable = false;
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (raw !== null) {
      try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === 'string')) throw new Error('Historial de búsqueda inválido');
        items = normalizeHistory(parsed);
      } catch {
        corruptRaw = raw;
      }
    }
  } catch {
    writable = false;
    unavailable = true;
  }
  snapshot = { items, unavailable };
}

function publish(items) {
  let unavailable = snapshot.unavailable;
  if (writable) {
    try {
      const storage = window.localStorage;
      if (corruptRaw !== null) {
        const backupKey = `${HISTORY_KEY}.corrupt`;
        const backup = storage.getItem(backupKey);
        if (backup !== null && backup !== corruptRaw) throw new Error('Ya existe una copia de respaldo del historial');
        if (backup === null) storage.setItem(backupKey, corruptRaw);
        corruptRaw = null;
      }
      storage.setItem(HISTORY_KEY, JSON.stringify(items));
    } catch {
      writable = false;
      unavailable = true;
    }
  }
  snapshot = { items, unavailable };
  listeners.forEach((listener) => listener());
}

export function getHistorySnapshot() {
  initialize();
  return snapshot;
}

export function subscribeHistory(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function addHistory(query) {
  initialize();
  const value = query.trim();
  if (!value || value.length > MAX_LENGTH) return;
  const items = normalizeHistory([value, ...snapshot.items]);
  if (JSON.stringify(items) !== JSON.stringify(snapshot.items)) publish(items);
}

export function removeHistory(query) {
  initialize();
  const index = snapshot.items.indexOf(query);
  if (index < 0) return null;
  const operation = { query, index };
  lastRemoval = operation;
  publish(snapshot.items.filter((item) => item !== query));
  return () => {
    if (lastRemoval !== operation) return;
    lastRemoval = null;
    if (snapshot.items.some((item) => item.toLowerCase() === query.toLowerCase())) return;
    if (snapshot.items.length >= LIMIT) return 'full';
    const items = [...snapshot.items];
    items.splice(Math.min(index, items.length), 0, query);
    publish(normalizeHistory(items));
  };
}
