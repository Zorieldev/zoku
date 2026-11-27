import { invoke } from '@tauri-apps/api/core';
import { markTiming } from '../utils/devTiming';
let document = null;
let initializing = null;
let queue = Promise.resolve();
let autoSaveTimer = null;
let generation = 0;
let persistedGeneration = 0;
function enqueue(operation) {
  const pending = queue.then(operation);
  queue = pending.catch(() => {});
  return pending;
}
export async function initStore(timing) {
  markTiming(timing, 'initStart');
  if (document === null) {
    initializing ??= invoke('prepare_settings_store').then(value => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Store inválido');
      document = value;
      return document;
    }).finally(() => {
      initializing = null;
    });
    await initializing;
  }
  markTiming(timing, 'initEnd');
  return document;
}
async function persist(timing, value = document, targetGeneration = generation) {
  clearTimeout(autoSaveTimer);
  autoSaveTimer = null;
  const snapshot = structuredClone(value);
  markTiming(timing, 'nativeSaveStart');
  await invoke('persist_app_store', {
    document: snapshot
  });
  persistedGeneration = targetGeneration;
  markTiming(timing, 'nativeSaveEnd');
}
function scheduleSave() {
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    autoSaveTimer = null;
    void enqueue(() => persistedGeneration === generation ? undefined : persist()).catch(error => {
      console.error('[Store] Escritura pendiente; se reintentará al guardar o salir:', error);
      window.dispatchEvent(new CustomEvent('zoku:store-write-failed'));
    });
  }, 100);
}
export async function getStore(key, timing) {
  await initStore(timing);
  return structuredClone(document[key]);
}
export async function setStoreValues(values, {
  awaitSave = false,
  timing
} = {}) {
  const snapshot = structuredClone(values);
  await initStore(timing);
  return enqueue(async () => {
    markTiming(timing, 'nativeSetStart');
    const next = {
      ...document,
      ...snapshot
    };
    const nextGeneration = generation + 1;
    markTiming(timing, 'nativeSetEnd');
    if (!awaitSave && !Object.hasOwn(snapshot, 'settings')) {
      document = next;
      generation = nextGeneration;
      scheduleSave();
      return;
    }
    await persist(timing, next, nextGeneration);
    document = next;
    generation = nextGeneration;
  });
}
export function setStore(key, value, options) {
  return setStoreValues({
    [key]: value
  }, options);
}
export async function saveStore(timing) {
  await initStore(timing);
  return enqueue(() => persist(timing));
}
export async function clearStore() {
  await initStore();
  return enqueue(async () => {
    const nextGeneration = generation + 1;
    await persist(undefined, {}, nextGeneration);
    document = {};
    generation = nextGeneration;
  });
}
