import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { invoke, isTauri } from '@tauri-apps/api/core';
import es from '../locales/es.json';
import en from '../locales/en.json';

export function detectSystemUiLanguage(rawLocale) {
  const locale =
    rawLocale !== undefined
      ? rawLocale
      : globalThis.navigator?.language || globalThis.navigator?.languages?.[0] || '';
  return String(locale || '').trim().toLowerCase().startsWith('es') ? 'es' : 'en';
}

function detectDefaultUiLanguage() {
  if (
    import.meta.env?.MODE === 'test' ||
    Boolean(import.meta.env?.VITEST) ||
    Boolean(globalThis.process?.env?.VITEST)
  ) {
    return 'es';
  }
  return detectSystemUiLanguage();
}

export function normalizeUiLanguage(value) {
  if (value === 'en') return 'en';
  if (value === 'es') return 'es';
  return detectDefaultUiLanguage();
}

const initialLanguage = detectDefaultUiLanguage();

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources: {
      es: { translation: es },
      en: { translation: en },
    },
    lng: initialLanguage,
    fallbackLng: 'es',
    initImmediate: false,
    interpolation: {
      escapeValue: false,
    },
  });
}

if (typeof document !== 'undefined' && document.documentElement) {
  document.documentElement.lang = i18n.language || initialLanguage;
}

export function setUiLanguage(lang) {
  const normalized = normalizeUiLanguage(lang);

  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = normalized;
  }

  if (isTauri()) {
    void invoke('set_tray_language', { language: normalized }).catch(() => {});
  }

  if (i18n.language !== normalized) {
    return i18n.changeLanguage(normalized);
  }
  return Promise.resolve(i18n.t);
}

export default i18n;
