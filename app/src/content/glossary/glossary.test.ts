import { describe, expect, it } from 'vitest';
import { lookupWord } from './index';
import { cleanWord, lemmaCandidates } from './lemma';

describe('glossary (tap a word)', () => {
  it('strips punctuation', () => {
    expect(cleanWord('„Bahnhof,')).toBe('Bahnhof');
  });
  it('finds a noun in the singular and in the plural', () => {
    expect(lookupWord('Passwort', 'ru')).toMatchObject({ lemma: 'das Passwort', text: 'пароль' });
    expect(lookupWord('Passwörter', 'ru')?.text).toBe('пароль');
  });
  it('finds a conjugated verb through the infinitive', () => {
    expect(lemmaCandidates('suche')).toContain('suchen');
    expect(lookupWord('suchst', 'en')).toMatchObject({ lemma: 'suchen', text: 'to search' });
  });
  it('falls back to English when the language has no translation', () => {
    expect(lookupWord('Handy', 'tr')).toMatchObject({ lang: 'en', text: 'mobile phone' });
  });
  it('German UI gets the base form only; unknown words give null', () => {
    expect(lookupWord('Handy', 'de')).toMatchObject({ lemma: 'das Handy', text: null });
    expect(lookupWord('Xyzzyq', 'ru')).toBeNull();
  });
  it('basic function words and forms are in (Wir, mir, ist, im, Bücher-less)', () => {
    expect(lookupWord('Wir', 'ru')?.text).toBe('мы');
    expect(lookupWord('mir', 'en')?.lemma).toBe('ich');
    expect(lookupWord('ist', 'tr')?.text).toBe('olmak');
    expect(lookupWord('im', 'es')?.lemma).toBe('in');
    expect(lookupWord('gehst', 'ar')?.text).toBe('يذهب');
  });
  it('punctuation around the word is ignored', () => {
    expect(lookupWord('Wir,', 'ru')?.text).toBe('мы');
    expect(lookupWord('„Wir?“', 'ru')?.text).toBe('мы');
  });
});
