import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { prefs } from '../lib/prefs';
import de from '../locales/de.json';
import { applyDirection } from './direction';
import { DEFAULT_LANGUAGE, type Language, pickLanguage } from './languages';

// German is bundled (fallback); the others are loaded on demand.
const loaders = import.meta.glob<{ default: Record<string, string> }>('../locales/[a-z][a-z].json');

async function load(lang: Language) {
  if (lang === DEFAULT_LANGUAGE || i18next.hasResourceBundle(lang, 'translation')) return;
  const loader = loaders[`../locales/${lang}.json`];
  if (!loader) return;
  i18next.addResourceBundle(lang, 'translation', (await loader()).default);
}

export async function setLanguage(lang: Language) {
  await load(lang);
  await i18next.changeLanguage(lang);
  prefs.setLang(lang);
  applyDirection(lang);
}

export async function initI18n() {
  const lang = pickLanguage(prefs.getLang(), navigator.languages ?? []);
  await i18next.use(initReactI18next).init({
    lng: DEFAULT_LANGUAGE,
    fallbackLng: DEFAULT_LANGUAGE,
    resources: { de: { translation: de } },
    keySeparator: false, // keys are flat and contain dots: "wheel.spin"
    interpolation: { prefix: '{', suffix: '}', escapeValue: false },
    returnNull: false,
  });
  await setLanguage(lang);
}
