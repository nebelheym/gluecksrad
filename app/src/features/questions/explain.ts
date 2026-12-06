import type { ExplanationLang, Question } from '../../content/questions';

export interface PickedExplanation {
  text: string;
  lang: ExplanationLang;
  /** The UI language had no explanation, German is shown instead. */
  fallback: boolean;
  /** Not German, and not checked by a human yet: show "translation not verified". */
  unverified: boolean;
}

/** QST-05: the UI language if there is an explanation, otherwise German. */
/** Anything that carries explanations per language (a QST question, a Lesen item). */
export type Explained = Pick<Question, 'explanation' | 'explanationReviewed'>;

export function pickExplanation(q: Explained, uiLang: string): PickedExplanation | null {
  const own = q.explanation[uiLang as ExplanationLang];
  const lang = (
    own ? uiLang : q.explanation.de ? 'de' : (Object.keys(q.explanation)[0] ?? 'de')
  ) as ExplanationLang;
  const text = q.explanation[lang];
  if (!text) return null;
  return {
    text,
    lang,
    fallback: lang !== uiLang,
    unverified: lang !== 'de' && !q.explanationReviewed.includes(lang),
  };
}

export interface Segment {
  text: string;
  german: boolean;
}

const WORD = "[A-Za-zÄÖÜäöüß]+(?:[-'/][A-Za-zÄÖÜäöüß]+)*";
const GERMAN_RUN = new RegExp(`${WORD}(?:[ ]+${WORD}|\\.(?=[ ]*[A-Za-zÄÖÜäöüß]))*\\.?`, 'g');

/**
 * QST-05.4: German words inside a non-German explanation (`gehe ich`, `dem`) are marked
 * so they can get `lang="de" dir="ltr"` even in Arabic text.
 */
export function splitGerman(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(GERMAN_RUN)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ text: text.slice(last, i), german: false });
    out.push({ text: m[0], german: true });
    last = i + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), german: false });
  return out;
}
