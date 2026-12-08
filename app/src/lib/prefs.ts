import type { Language } from '../i18n/languages';

export type Scale = 'normal' | 'projector';
/** Who is using the app: one student on their phone, or the teacher with the whole group. */
export type UseMode = 'solo' | 'group';

const LANG_KEY = 'startklar_lang';
const SCALE_KEY = 'startklar_scale';
const USE_KEY = 'startklar_use';
const LEVEL_KEY = 'startklar_level';
const GLOSS_KEY = 'startklar_gloss';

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
  getUse: (): UseMode => (read(USE_KEY) === 'group' ? 'group' : 'solo'),
  setUse: (m: UseMode) => write(USE_KEY, m),
  /** tap-a-word translation; on unless switched off */
  getGloss: () => read(GLOSS_KEY) !== 'off',
  setGloss: (on: boolean) => write(GLOSS_KEY, on ? 'on' : 'off'),
  getLevel: () => read(LEVEL_KEY),
  setLevel: (id: string) => write(LEVEL_KEY, id),
};
