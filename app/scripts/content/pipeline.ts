// Pure steps of the Gemini content pipeline (QST-01/02). No I/O, so they can be tested.
import { MAX_ANSWER, MAX_TEXT } from '../../src/content/questions/rules.ts';
import type { ExplanationLang, Question, QuestionSet } from '../../src/content/questions/types.ts';

export const LANGS: ExplanationLang[] = ['de', 'en', 'ru', 'tr', 'ar', 'es'];

export interface Brief {
  id: string;
  number: number;
  level: 'A2' | 'B1';
  slug: string;
  title: string;
  description: string;
  blooketMode: string;
  source: string;
  /** Lesson theme and grammar limits, passed to the generator. */
  notes?: string;
  topics: { name: string; count: number; focus: string }[];
}

/** One generated question waiting for acceptance. */
export interface Candidate {
  key: string;
  topic: string;
  text: string;
  answers: string[];
  correct: number;
  explanation: Record<ExplanationLang, string>;
  /** Why the automatic checks rejected it; empty = accepted so far. */
  problems: string[];
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** Identity of a question: sentence plus the set of options. */
export const fingerprint = (q: { text: string; answers: string[] }) =>
  [norm(q.text), ...q.answers.map(norm).sort()].join('|');

/** Hard rules; stricter than QST-02 (long options and missing languages reject). */
export function formProblems(c: Candidate, seen: Set<string>): string[] {
  const out: string[] = [];
  if (!c.text.trim() || c.text.length > MAX_TEXT) out.push(`text length ${c.text.length}`);
  if (c.answers.length !== 4) out.push(`${c.answers.length} answers`);
  if (c.answers.some((a) => !a.trim() || a.length > MAX_ANSWER)) out.push('empty or long answer');
  if (new Set(c.answers.map(norm)).size !== c.answers.length) out.push('repeated answer');
  if (!Number.isInteger(c.correct) || c.correct < 1 || c.correct > 4) out.push('bad correct');
  for (const l of LANGS) if (!c.explanation[l]?.trim()) out.push(`no explanation ${l}`);
  if (!/[а-яё]/i.test(c.explanation.ru ?? '')) out.push('ru explanation is not Russian');
  if (!/[\u0600-\u06FF]/.test(c.explanation.ar ?? '')) out.push('ar explanation is not Arabic');
  if (seen.has(fingerprint(c))) out.push('duplicate');
  return out;
}

/** QST-05.4: wrap every Latin-script run of an Arabic text in FSI…PDI. */
export function isolateGerman(ar: string): string {
  const letter = 'A-Za-zÄÖÜäöüß';
  const run = new RegExp(`[-–]?[${letter}](?:[${letter}0-9 +=\\-–…'’.,/!?]*[${letter}0-9…])?`, 'g');
  return ar.replace(/[\u2066-\u2069]/g, '').replace(run, '\u2068$&\u2069');
}

function shuffle<T>(list: T[], random: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/**
 * Takes the planned number per topic, mixes topics, spreads the correct option evenly
 * over positions 1–4 and builds the set. Everything stays unreviewed.
 */
export function assemble(
  brief: Brief,
  candidates: Candidate[],
  rejected: Set<string>,
  random: () => number = Math.random,
): QuestionSet {
  const queues = brief.topics.map((t) => {
    const ok = candidates.filter(
      (c) => c.topic === t.name && !c.problems.length && !rejected.has(c.key),
    );
    if (ok.length < t.count)
      throw new Error(`Topic "${t.name}": ${ok.length} accepted, ${t.count} needed`);
    // Spread over the whole pool: Gemini orders by subtopic, the first N would miss the last ones.
    return Array.from(
      { length: t.count },
      (_, i) => ok[Math.floor((i * ok.length) / t.count)] as Candidate,
    );
  });
  const ordered: Candidate[] = [];
  while (queues.some((q) => q.length)) {
    // Largest remaining topic first, so no topic piles up at the end.
    for (const q of [...queues].sort((a, b) => b.length - a.length)) {
      const next = q.shift();
      if (next) ordered.push(next);
    }
  }
  const positions = shuffle(
    ordered.map((_, i) => (i % 4) + 1),
    random,
  );
  const questions = ordered.map((c, i): Question => {
    const target = positions[i] as number;
    const answers = [...c.answers] as Question['answers'];
    const from = c.correct - 1;
    const to = target - 1;
    [answers[from], answers[to]] = [answers[to] as string, answers[from] as string];
    return {
      id: `${brief.id}-${String(i + 1).padStart(2, '0')}`,
      text: c.text,
      answers,
      correct: target as Question['correct'],
      timeLimit: c.text.length > 50 ? 30 : 20,
      topic: c.topic,
      explanation: { ...c.explanation, ar: isolateGerman(c.explanation.ar) },
      explanationReviewed: [],
      reviewed: false,
    };
  });
  const { id, number, level, title, description, blooketMode, source } = brief;
  return {
    id,
    number,
    level,
    version: 1,
    title,
    description,
    blooketMode,
    source,
    frozen: null,
    questions,
  };
}
