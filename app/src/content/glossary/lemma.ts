/**
 * Simple German lemmatizer for the tap-a-word glossary (no external service, works offline).
 * It does not parse grammar: it proposes candidate base forms, ordered from most to least likely,
 * and the glossary uses the first one it knows.
 */

const NOUN_ENDINGS = ['en', 'n', 'es', 'e', 's', 'er'];
const ADJ_ENDINGS = ['em', 'en', 'er', 'es', 'e'];
const VERB_ENDINGS = ['est', 'et', 'st', 'te', 'ten', 'tet', 'test', 'e', 't', 'en', 'n'];

/** Strip punctuation and quotes around a token; keeps letters, apostrophes and hyphens inside. */
export function cleanWord(raw: string): string {
  return raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

/** Candidate base forms for a (cleaned) word, lowercase, most likely first. */
export function lemmaCandidates(word: string): string[] {
  const w = word.toLowerCase();
  const out: string[] = [w];
  const add = (c: string) => {
    if (c.length >= 2 && !out.includes(c)) out.push(c);
  };
  // participle ge-…-t / ge-…-en
  if (w.startsWith('ge') && w.length > 5) {
    const rest = w.slice(2);
    if (rest.endsWith('t')) add(`${rest.slice(0, -1)}en`);
    if (rest.endsWith('en')) add(rest);
  }
  for (const e of VERB_ENDINGS) if (w.endsWith(e)) add(`${w.slice(0, -e.length)}en`);
  for (const e of NOUN_ENDINGS) if (w.endsWith(e)) add(w.slice(0, -e.length));
  for (const e of ADJ_ENDINGS) if (w.endsWith(e)) add(w.slice(0, -e.length));
  // plural umlaut back to singular: Bahnhöfe -> Bahnhof is handled by the plural column in the vocab
  return out;
}
