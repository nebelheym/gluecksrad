/** LSN-02/03/06: a lesson turned into runnable steps, progress and the lesson test. Pure. */
import type {
  BuildItem,
  ChoiceItem,
  Exercise,
  GapItem,
  Lesson,
  LessonTopic,
  MatchPair,
  TransformItem,
} from '../../content/lessons/types.ts';
import type { QuestionSet } from '../../content/questions/types.ts';
import type { Attempt } from '../../data/types.ts';
import { cryptoInt, type Rng } from '../../lib/random.ts';

/** Where an answer is logged: a lesson item, or the QST question a lesson refers to (LSN-01.6). */
export interface Ref {
  setId: string;
  setVersion: number;
  questionId: string;
}
export const refKey = (r: Ref) => `${r.setId}@${r.setVersion}#${r.questionId}`;

interface StepBase {
  topicId: string;
  exercise: Exercise;
}
export type Step =
  | (StepBase & { kind: 'choice'; item: ChoiceItem; ref: Ref })
  | (StepBase & { kind: 'gap_bank' | 'gap_free'; item: GapItem; ref: Ref })
  | (StepBase & { kind: 'transform'; item: TransformItem; ref: Ref })
  | (StepBase & { kind: 'build'; item: BuildItem; ref: Ref })
  | (StepBase & { kind: 'match'; pairs: { pair: MatchPair; ref: Ref }[] });

const latestSet = (sets: QuestionSet[], id: string): QuestionSet | undefined =>
  sets
    .filter((s) => s.id === id)
    .reduce<QuestionSet | undefined>((a, s) => (!a || s.version > a.version ? s : a), undefined);

/** Choice items an exercise refers to, as lesson items with their QST log key. */
export function referencedChoices(
  ex: Exercise,
  sets: QuestionSet[],
): { item: ChoiceItem; ref: Ref }[] {
  if (ex.type !== 'choice' || !ex.from) return [];
  const set = latestSet(sets, ex.from.set);
  if (!set) return [];
  const { topic, ids } = ex.from;
  const qs = ids
    ? ids.map((id) => set.questions.find((q) => q.id === id)).filter((q) => !!q)
    : set.questions.filter((q) => q.topic === topic);
  return qs.map((q) => ({
    item: {
      id: q.id,
      text: q.text,
      options: [...q.answers],
      correct: q.correct,
      explanation: q.explanation,
      explanationReviewed: q.explanationReviewed,
      reviewed: q.reviewed,
    },
    ref: { setId: set.id, setVersion: set.version, questionId: q.id },
  }));
}

const own = (lesson: Lesson, ex: Exercise, itemId: string): Ref => ({
  setId: lesson.id,
  setVersion: lesson.version,
  questionId: `${ex.id}.${itemId}`,
});

/** Every step of a topic, exercises in file order (LSN-03.3). */
export function topicSteps(lesson: Lesson, topic: LessonTopic, sets: QuestionSet[]): Step[] {
  const out: Step[] = [];
  const base = (exercise: Exercise) => ({ topicId: topic.id, exercise });
  for (const ex of topic.exercises) {
    switch (ex.type) {
      case 'choice':
        for (const { item, ref } of referencedChoices(ex, sets))
          out.push({ ...base(ex), kind: 'choice', item, ref });
        for (const item of ex.items ?? [])
          out.push({ ...base(ex), kind: 'choice', item, ref: own(lesson, ex, item.id) });
        break;
      case 'gap_bank':
      case 'gap_free':
        for (const item of ex.items)
          out.push({ ...base(ex), kind: ex.type, item, ref: own(lesson, ex, item.id) });
        break;
      case 'transform':
        for (const item of ex.items)
          out.push({ ...base(ex), kind: 'transform', item, ref: own(lesson, ex, item.id) });
        break;
      case 'build':
        for (const item of ex.items)
          out.push({ ...base(ex), kind: 'build', item, ref: own(lesson, ex, item.id) });
        break;
      case 'match':
        out.push({
          ...base(ex),
          kind: 'match',
          pairs: ex.pairs.map((pair) => ({ pair, ref: own(lesson, ex, pair.id) })),
        });
        break;
    }
  }
  return out;
}

/** Log keys a step writes. */
export const stepRefs = (s: Step): Ref[] =>
  s.kind === 'match' ? s.pairs.map((p) => p.ref) : [s.ref];

/** Number of scored points in a step (a match counts each pair). */
export const stepSize = (s: Step) => stepRefs(s).length;

export function shuffle<T>(arr: readonly T[], rng: Rng = cryptoInt): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/** Latest attempt per log key. */
export function latestByRef(attempts: Attempt[]): Map<string, Attempt> {
  const m = new Map<string, Attempt>();
  for (const a of [...attempts].sort((x, y) => x.createdAt.localeCompare(y.createdAt)))
    m.set(refKey(a), a);
  return m;
}

export interface Progress {
  total: number;
  answered: number;
  correct: number;
}

export function progressOf(steps: Step[], latest: Map<string, Attempt>): Progress {
  const p: Progress = { total: 0, answered: 0, correct: 0 };
  for (const r of steps.flatMap(stepRefs)) {
    p.total++;
    const a = latest.get(refKey(r));
    if (!a) continue;
    p.answered++;
    if (a.correct) p.correct++;
  }
  return p;
}

/** "Repeat mistakes": steps (and match pairs) whose latest answer was wrong. */
export function onlyWrong(steps: Step[], latest: Map<string, Attempt>): Step[] {
  const wrong = (r: Ref) => latest.get(refKey(r))?.correct === false;
  const out: Step[] = [];
  for (const s of steps) {
    if (s.kind === 'match') {
      const pairs = s.pairs.filter((p) => wrong(p.ref));
      if (pairs.length) out.push({ ...s, pairs });
    } else if (wrong(s.ref)) out.push(s);
  }
  return out;
}

export const FINAL_SIZE = 20;
const MATCH_IN_FINAL = 4;

/**
 * LSN-06: about FINAL_SIZE points, evenly from every topic, mixed types; a match exercise
 * comes in as a block of up to 4 pairs. Random each run.
 */
export function finalSteps(
  lesson: Lesson,
  sets: QuestionSet[],
  rng: Rng = cryptoInt,
  size = FINAL_SIZE,
): Step[] {
  const perTopic = lesson.topics.map((t) => topicSteps(lesson, t, sets));
  const quota = Math.ceil(size / Math.max(1, perTopic.length));
  const picked: Step[] = [];
  for (const steps of perTopic) {
    // round-robin over exercises so every type appears
    const byEx = new Map<string, Step[]>();
    for (const s of shuffle(steps, rng)) {
      const k = s.exercise.id;
      byEx.set(k, [...(byEx.get(k) ?? []), s]);
    }
    const queues = shuffle([...byEx.values()], rng);
    let n = 0;
    while (n < quota && queues.some((q) => q.length)) {
      for (const q of queues) {
        if (n >= quota) break;
        const s = q.shift();
        if (!s) continue;
        if (s.kind === 'match') {
          const pairs = shuffle(s.pairs, rng).slice(0, Math.min(MATCH_IN_FINAL, s.pairs.length));
          picked.push({ ...s, pairs });
          n += pairs.length;
        } else {
          picked.push(s);
          n++;
        }
      }
    }
  }
  return shuffle(picked, rng);
}

/** QST questions some lesson refers to: `setId#questionId`. */
export function coveredQuestions(lessons: Lesson[], sets: QuestionSet[]): Set<string> {
  const out = new Set<string>();
  for (const l of lessons)
    for (const t of l.topics)
      for (const ex of t.exercises)
        for (const { ref } of referencedChoices(ex, sets))
          out.add(`${ref.setId}#${ref.questionId}`);
  return out;
}

/** A set is fully used by lessons: Üben shows it only through them (LSN-07.3). */
export const isCovered = (set: QuestionSet, covered: Set<string>) =>
  set.questions.every((q) => covered.has(`${set.id}#${q.id}`));

/** 0 to 3 stars for a topic: share of its points answered correctly (latest answer counts). */
export function starsOf(p: Progress): 0 | 1 | 2 | 3 {
  if (p.total === 0 || p.correct === 0) return 0;
  const r = p.correct / p.total;
  return r >= 0.9 ? 3 : r >= 0.6 ? 2 : r >= 0.3 ? 1 : 0;
}
