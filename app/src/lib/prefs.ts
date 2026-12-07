import type { Language } from '../i18n/languages';

export type Scale = 'normal' | 'projector';

const LANG_KEY = 'startklar_lang';
const SCALE_KEY = 'startklar_scale';
const LEVEL_KEY = 'startklar_level';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage unavailable (private mode): the choice just is not remembered
  }
}

export const prefs = {
  getLang: () => read(LANG_KEY),
  setLang: (lang: Language) => write(LANG_KEY, lang),
  getScale: (): Scale => (read(SCALE_KEY) === 'projector' ? 'projector' : 'normal'),
  setScale: (scale: Scale) => write(SCALE_KEY, scale),
  getLevel: () => read(LEVEL_KEY),
  setLevel: (id: string) => write(LEVEL_KEY, id),
};
