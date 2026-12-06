import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { directionOf, LANGUAGES, pickLanguage } from './languages';

const dir = join(import.meta.dirname, '../locales');
const load = (l: string): Record<string, string> =>
  JSON.parse(readFileSync(join(dir, `${l}.json`), 'utf8'));
const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe('locales', () => {
  const de = load('de');
  for (const lang of LANGUAGES.filter((l) => l !== 'de')) {
    it(`${lang} has exactly the keys of de.json`, () => {
      const other = load(lang);
      expect(Object.keys(de).filter((k) => !(k in other))).toEqual([]);
      expect(Object.keys(other).filter((k) => !(k in de))).toEqual([]);
    });
    it(`${lang} keeps the {placeholders} of de.json`, () => {
      const other = load(lang);
      for (const k of Object.keys(de)) {
        expect(placeholders(other[k] ?? ''), k).toEqual(placeholders(de[k] ?? ''));
      }
    });
  }
  it('has a file per language and a status entry', () => {
    const files = readdirSync(dir).filter((f) => /^[a-z]{2}\.json$/.test(f));
    expect(files.sort()).toEqual([...LANGUAGES].map((l) => `${l}.json`).sort());
    const status = JSON.parse(readFileSync(join(dir, '_status.json'), 'utf8'));
    expect(Object.keys(status).sort()).toEqual([...LANGUAGES].sort());
  });
});

describe('language choice', () => {
  it('prefers the saved language', () => expect(pickLanguage('tr', ['en'])).toBe('tr'));
  it('falls back to a supported browser language', () =>
    expect(pickLanguage(null, ['fr-FR', 'ar-EG', 'en'])).toBe('ar'));
  it('falls back to German', () => expect(pickLanguage('xx', ['fr'])).toBe('de'));
  it('only Arabic is right-to-left', () => {
    expect(LANGUAGES.filter((l) => directionOf(l) === 'rtl')).toEqual(['ar']);
  });
});
