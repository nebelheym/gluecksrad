import { parseVocab, type VocabEntry } from '../vocab/core.ts';
import extra from './extra.json';
import { cleanWord, lemmaCandidates } from './lemma.ts';

/** Translations by language code; `de` is never a key (German UI gets the base form only). */
export type Gloss = Partial<Record<'ru' | 'en' | 'tr' | 'ar' | 'es', string>>;

export interface GlossHit {
  /** base form, with article for nouns: "der Bahnhof" */
  lemma: string;
  /** translation in the wanted language, or the English fallback; `null` when we have none */
  text: string | null;
  /** language the text really is in */
  lang: keyof Gloss | null;
}

interface Entry {
  lemma: string;
  gloss: Gloss;
}

const files = import.meta.glob<string>('../vocab/*.txt', {
  eager: true,
  query: '?raw',
  import: 'default',
});

const index = new Map<string, Entry>();
const forms = new Map<string, string>(Object.entries(extra.forms));

function put(key: string, entry: Entry) {
  const k = key.toLowerCase();
  if (!index.has(k)) index.set(k, entry);
}

function fromVocab(e: VocabEntry) {
  if (e.type === 'phrase') return;
  const [ru, en] = e.translations;
  const gloss: Gloss = {};
  if (ru) gloss.ru = ru;
  if (en) gloss.en = en;
  const lemma = e.gender ? `${e.gender} ${e.german}` : e.german;
  const entry: Entry = { lemma, gloss };
  put(e.german, entry);
  for (const p of e.plural.split(/[,/]/)) {
    const pl = p.trim();
    if (pl && pl !== '-' && pl !== 'pl') put(pl, entry);
  }
}

for (const text of Object.values(files)) {
  for (const entries of parseVocab(text).values()) for (const e of entries) fromVocab(e);
}

// Gemini-generated entries override nothing but fill other languages (merged into existing ones).
for (const [lemma, gloss] of Object.entries(
  extra.entries as Record<string, Gloss & { lemma?: string }>,
)) {
  const have = index.get(lemma.toLowerCase());
  if (have) have.gloss = { ...have.gloss, ...gloss };
  else put(lemma, { lemma: gloss.lemma ?? lemma, gloss });
}

/** Look a word up as it stands in a text. Returns null when it is not in the glossary. */
export function lookupWord(raw: string, lang: string): GlossHit | null {
  const word = cleanWord(raw);
  if (!word) return null;
  const direct = forms.get(word.toLowerCase());
  const candidates = direct ? [direct, ...lemmaCandidates(word)] : lemmaCandidates(word);
  for (const c of candidates) {
    const entry = index.get(c);
    if (!entry) continue;
    const g = entry.gloss;
    if (lang !== 'de' && lang in g) {
      return {
        lemma: entry.lemma,
        text: g[lang as keyof Gloss] ?? null,
        lang: lang as keyof Gloss,
      };
    }
    if (lang !== 'de' && g.en) return { lemma: entry.lemma, text: g.en, lang: 'en' };
    return { lemma: entry.lemma, text: null, lang: null };
  }
  return null;
}

export { cleanWord };
export const _glossarySize = () => index.size;
