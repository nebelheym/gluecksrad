// Pure steps of the Gemini lesson pipeline (LSN-01/02/05). No I/O, so they can be tested.
import {
  type Exercise,
  type ExerciseType,
  type FromSet,
  GAP,
  type Lesson,
  type LessonLevel,
  type LessonTopic,
} from '../../src/content/lessons/types.ts';
import type { ExplanationLang } from '../../src/content/questions/types.ts';
import { checkText, loose } from '../../src/features/lessons/check.ts';
import { isolateGerman, LANGS } from './pipeline.ts';

export interface ExerciseBrief {
  /** Stable inside the lesson. */
  id: string;
  type: ExerciseType;
  /** Items (pairs for match) wanted. Not used with `from`. */
  count?: number;
  focus?: string;
  instruction?: string;
  example?: string;
  /** gap_bank: the words in the box, distractors included. */
  bank?: string[];
  /** choice only: reuse QST questions instead of generating. */
  from?: FromSet;
}

export interface LessonBrief {
  /** e.g. `b1-1-l03`; also the file name. */
  id: string;
  level: LessonLevel;
  lesson: number;
  title: string;
  source: string;
  /** Lesson theme and grammar limits, passed to the generator. */
  notes?: string;
  /** For an existing lesson, topics are matched by id and exercises are appended. */
  topics: { id: string; title: string; kind: LessonTopic['kind']; exercises: ExerciseBrief[] }[];
}

/** Item as Gemini returns it; which fields are set depends on the exercise type. */
export interface RawItem {
  text?: string;
  options?: string[];
  correct?: number;
  /** gap_*: one list per gap; transform and build: full sentences. */
  answers?: string[] | string[][];
  hint?: string;
  cue?: string;
  chunks?: string[];
  prompt?: string;
  answer?: string;
  explanation: Record<ExplanationLang, string>;
}

export interface LessonCandidate {
  key: string;
  exercise: string;
  item: RawItem;
  /** Why the automatic checks rejected it; empty = accepted so far. */
  problems: string[];
  /** Accepted sentences the checker added (transform, build); the reviewer looks at them. */
  added?: string[];
}

export const INSTRUCTIONS: Record<ExerciseType, string> = {
  choice: 'Kreuzen Sie an.',
  gap_bank: 'Ergänzen Sie. Die Wörter stehen im Kasten.',
  gap_free: 'Ergänzen Sie.',
  transform: 'Schreiben Sie Sätze wie im Beispiel.',
  build: 'Bilden Sie Sätze.',
  match: 'Was passt zusammen? Ordnen Sie zu.',
};

/** Identity of an item: its German sentence(s). */
export const itemKey = (i: Partial<RawItem>) =>
  loose([i.text ?? i.prompt ?? i.chunks?.join(' ') ?? '', i.answer ?? ''].join(' '));

const words = (s: string) =>
  loose(s.replace(/[.!?;:"()]/g, ' '))
    .split(' ')
    .filter(Boolean)
    .sort()
    .join(' ');

/** A `build` sentence must use exactly the chunks. */
export const usesChunks = (sentence: string, chunks: string[]) =>
  words(sentence) === words(chunks.join(' '));

const gapCount = (text: string) => text.split(GAP).length - 1;
const filled = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

export function lessonFormProblems(ex: ExerciseBrief, item: RawItem, seen: Set<string>): string[] {
  const out: string[] = [];
  for (const l of LANGS) if (!item.explanation?.[l]?.trim()) out.push(`no explanation ${l}`);
  if (!/[а-яё]/i.test(item.explanation?.ru ?? '')) out.push('ru explanation is not Russian');
  if (!/[؀-ۿ]/.test(item.explanation?.ar ?? '')) out.push('ar explanation is not Arabic');
  switch (ex.type) {
    case 'choice': {
      const o = item.options ?? [];
      if (!filled(item.text)) out.push('no text');
      if (o.length < 2 || o.length > 4 || !o.every(filled)) out.push(`${o.length} options`);
      if (new Set(o.map(loose)).size !== o.length) out.push('repeated option');
      const c = item.correct ?? 0;
      if (!Number.isInteger(c) || c < 1 || c > o.length) out.push('bad correct');
      break;
    }
    case 'gap_bank':
    case 'gap_free': {
      const a = (item.answers ?? []) as string[][];
      if (!filled(item.text)) out.push('no text');
      if (!a.length || gapCount(item.text ?? '') !== a.length)
        out.push(`${gapCount(item.text ?? '')} gaps, ${a.length} answer lists`);
      if (a.some((g) => !Array.isArray(g) || !g.length || !g.every(filled)))
        out.push('empty answer');
      else if (ex.type === 'gap_bank' && a.some((g) => g.some((w) => !ex.bank?.includes(w))))
        out.push('answer is not in the box');
      break;
    }
    case 'transform': {
      const a = (item.answers ?? []) as string[];
      if (!filled(item.text)) out.push('no text');
      if (!a.length || !a.every(filled)) out.push('no answers');
      break;
    }
    case 'build': {
      const c = item.chunks ?? [];
      if (c.length < 3 || !c.every(filled)) out.push(`${c.length} chunks`);
      if (((item.answers ?? []) as string[]).some((s) => !usesChunks(s, c)))
        out.push('answer does not use the chunks');
      break;
    }
    case 'match':
      if (!filled(item.prompt) || !filled(item.answer)) out.push('empty pair');
      break;
  }
  if (seen.has(itemKey(item))) out.push('duplicate');
  return out;
}

/** What the checker model returns; it never sees the key. */
export interface Verdict {
  key: string;
  /** choice: option numbers; match: right-hand numbers. */
  acceptable?: number[];
  /** gap_*: all fitting words per gap. */
  gaps?: string[][];
  /** transform, build: all correct sentences. */
  sentences?: string[];
  problem: string;
}

/**
 * Compares the blind solution with the key. Sets `problems`; for transform and build it also
 * adds the checker's further correct sentences, so students are not marked wrong for them.
 * `rights` is the numbered right-hand column the checker saw (match only).
 */
export function judge(
  ex: ExerciseBrief,
  c: LessonCandidate,
  v: Verdict | undefined,
  rights: string[] = [],
): void {
  c.problems = [];
  const fail = (m: string) => c.problems.push(`checker: ${m}`);
  if (!v) return void fail('no verdict');
  if (v.problem.trim()) return void fail(v.problem.trim());
  const item = c.item;
  switch (ex.type) {
    case 'choice': {
      const a = v.acceptable ?? [];
      if (a.length !== 1 || a[0] !== item.correct) fail(`acceptable [${a}], key ${item.correct}`);
      break;
    }
    case 'match': {
      const a = v.acceptable ?? [];
      if (a.length !== 1 || rights[(a[0] ?? 0) - 1] !== item.answer)
        fail(`fits: ${a.map((n) => rights[n - 1]).join(' / ') || 'nothing'}`);
      break;
    }
    case 'gap_bank':
    case 'gap_free': {
      const key = item.answers as string[][];
      const got = v.gaps ?? [];
      if (got.length !== key.length) return void fail(`solved ${got.length} of ${key.length} gaps`);
      key.forEach((accepted, i) => {
        const solved = got[i] ?? [];
        // A word the key misses would mark a correct student answer wrong.
        const extra = solved.filter((s) => checkText(s, accepted) === 'wrong');
        if (!solved.length || extra.length)
          fail(`gap ${i + 1}: also [${extra}], key [${accepted}]`);
        // In a box exercise every listed word must really fit.
        else if (ex.type === 'gap_bank' && accepted.some((a) => !solved.includes(a)))
          fail(`gap ${i + 1}: fits only [${solved}], key [${accepted}]`);
      });
      break;
    }
    case 'transform':
    case 'build': {
      const chunks = item.chunks ?? [];
      const key = [
        ...(ex.type === 'build' ? [chunks.join(' ')] : []),
        ...((item.answers ?? []) as string[]),
      ];
      const got = (v.sentences ?? []).filter((s) => ex.type !== 'build' || usesChunks(s, chunks));
      if (!got.some((s) => checkText(s, key) !== 'wrong'))
        return void fail(`solved differently: ${got.join(' / ') || 'nothing'}`);
      const added = got.filter((s) => checkText(s, key) === 'wrong');
      if (added.length) {
        c.added = added;
        item.answers = [...((item.answers ?? []) as string[]), ...added];
      }
      break;
    }
  }
}

function spread<T>(pool: T[], n: number): T[] {
  // Gemini orders by subtopic, the first N would miss the last ones.
  return Array.from({ length: n }, (_, i) => pool[Math.floor((i * pool.length) / n)] as T);
}

function buildExercise(
  ex: ExerciseBrief,
  candidates: LessonCandidate[],
  rejected: Set<string>,
): Exercise {
  const base = {
    id: ex.id,
    instruction: ex.instruction ?? INSTRUCTIONS[ex.type],
    ...(ex.example ? { example: ex.example } : {}),
  };
  if (ex.from) return { ...base, type: 'choice', from: ex.from };
  const want = ex.count ?? 0;
  const pool = candidates.filter(
    (c) => c.exercise === ex.id && !c.problems.length && !rejected.has(c.key),
  );
  if (pool.length < want)
    throw new Error(`Exercise "${ex.id}": ${pool.length} accepted, ${want} needed`);
  const items = spread(pool, want).map((c, i) => {
    const r = c.item;
    const meta = {
      id: String(i + 1),
      explanation: { ...r.explanation, ar: isolateGerman(r.explanation.ar) },
      explanationReviewed: [],
      reviewed: false,
    };
    switch (ex.type) {
      case 'choice': {
        // Move the right option so that it is not always in the same place.
        const options = [...(r.options ?? [])];
        const from = (r.correct ?? 1) - 1;
        const to = i % options.length;
        [options[from], options[to]] = [options[to] as string, options[from] as string];
        return { ...meta, text: r.text, options, correct: to + 1 };
      }
      case 'gap_bank':
        return { ...meta, text: r.text, answers: r.answers };
      case 'gap_free':
        return {
          ...meta,
          text: r.text,
          ...(r.hint?.trim() ? { hint: r.hint.trim() } : {}),
          answers: r.answers,
        };
      case 'transform':
        return {
          ...meta,
          text: r.text,
          ...(r.cue?.trim() ? { cue: r.cue.trim() } : {}),
          answers: r.answers,
        };
      case 'build': {
        const others = (r.answers ?? []) as string[];
        return { ...meta, chunks: r.chunks, ...(others.length ? { answers: others } : {}) };
      }
      default:
        return { ...meta, prompt: r.prompt, answer: r.answer };
    }
  });
  if (ex.type === 'match') return { ...base, type: 'match', pairs: items } as Exercise;
  return {
    ...base,
    type: ex.type,
    ...(ex.type === 'gap_bank' ? { bank: ex.bank } : {}),
    items,
  } as Exercise;
}

/**
 * Builds the lesson, or appends the new exercises to an existing one. Existing exercises and
 * their item ids stay untouched, so the students' answer log keeps counting.
 */
export function assembleLesson(
  brief: LessonBrief,
  candidates: LessonCandidate[],
  rejected: Set<string>,
  existing?: Lesson,
): Lesson {
  const lesson: Lesson = existing
    ? structuredClone(existing)
    : {
        id: brief.id,
        level: brief.level,
        lesson: brief.lesson,
        version: 1,
        title: brief.title,
        source: brief.source,
        topics: [],
      };
  const used = new Set(lesson.topics.flatMap((t) => t.exercises.map((e) => e.id)));
  for (const t of brief.topics) {
    let topic = lesson.topics.find((x) => x.id === t.id);
    if (!topic) {
      topic = { id: t.id, title: t.title, kind: t.kind, exercises: [] };
      lesson.topics.push(topic);
    }
    for (const ex of t.exercises) {
      if (used.has(ex.id)) throw new Error(`Exercise "${ex.id}" already exists in ${brief.id}`);
      used.add(ex.id);
      topic.exercises.push(buildExercise(ex, candidates, rejected));
    }
  }
  return lesson;
}

/** German and Russian only, so that acceptance is cheap. */
export function lessonReview(brief: LessonBrief, candidates: LessonCandidate[]): string {
  const out: string[] = [];
  for (const t of brief.topics)
    for (const ex of t.exercises) {
      if (ex.from) continue;
      out.push(`\n## ${t.title} / ${ex.id} (${ex.type})${ex.bank ? ` [${ex.bank}]` : ''}`);
      for (const c of candidates.filter((c) => c.exercise === ex.id && !c.problems.length)) {
        const i = c.item;
        const line =
          ex.type === 'choice'
            ? `${i.text}\n    ${i.options?.map((o, n) => (n + 1 === i.correct ? `*${o}` : o)).join(' | ')}`
            : ex.type === 'match'
              ? `${i.prompt} -> ${i.answer}`
              : ex.type === 'build'
                ? `${i.chunks?.join(' | ')}`
                : `${i.text}${i.hint ? ` ${i.hint}` : ''}${i.cue ? ` [${i.cue}]` : ''}`;
        const key =
          ex.type === 'gap_bank' || ex.type === 'gap_free'
            ? (i.answers as string[][]).map((g) => g.join(' / ')).join(' ; ')
            : ex.type === 'transform' || ex.type === 'build'
              ? ((i.answers ?? []) as string[]).join(' // ')
              : '';
        out.push(
          `${c.key} ${line}${key ? `\n    = ${key}` : ''}${c.added ? `\n    added by checker: ${c.added.join(' // ')}` : ''}\n    RU: ${i.explanation.ru}`,
        );
      }
    }
  return out.join('\n');
}
