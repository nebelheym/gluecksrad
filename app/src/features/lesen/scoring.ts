import type { LesenItem, LesenSet, LesenTeil } from '../../content/lesen';

/** An item with its number on the exam sheet (1–25 across the whole set). */
export interface Numbered {
  teil: LesenTeil;
  item: LesenItem;
  number: number;
}

export const numberedItems = (set: LesenSet): Numbered[] => {
  let n = 0;
  return set.teile.flatMap((teil) => teil.items.map((item) => ({ teil, item, number: ++n })));
};

/** For the attempt log: a Lesen set looks like any other set (id, version, questions). */
export const asSetLike = (set: LesenSet) => ({
  id: set.id,
  version: set.version,
  questions: set.teile.flatMap((t) => t.items.map((i) => ({ id: i.id }))),
});

/** An empty or missing answer is wrong. For Zuordnung "X" is an answer like any other. */
export const isCorrect = (item: { correct: string }, answer: string | undefined): boolean =>
  !!answer && answer === item.correct;

export interface PartScore {
  teil: number;
  correct: number;
  total: number;
  answered: number;
}

export interface Score {
  parts: PartScore[];
  correct: number;
  total: number;
}

/** Points per part and in total; one point per item. `teile` limits the parts that were taken. */
export function scoreSet(
  set: { teile: { teil: number; items: { id: string; correct: string }[] }[] },
  answers: Record<string, string>,
  teile: number[] = set.teile.map((t) => t.teil),
  /** only these item ids count (a "repeat mistakes" round) */
  only?: string[],
): Score {
  const parts = set.teile
    .filter((t) => teile.includes(t.teil))
    .map((t) => ({ teil: t.teil, items: t.items.filter((i) => !only || only.includes(i.id)) }))
    .filter((t) => t.items.length > 0)
    .map((t) => ({
      teil: t.teil,
      total: t.items.length,
      answered: t.items.filter((i) => !!answers[i.id]).length,
      correct: t.items.filter((i) => isCorrect(i, answers[i.id])).length,
    }));
  return {
    parts,
    correct: parts.reduce((n, p) => n + p.correct, 0),
    total: parts.reduce((n, p) => n + p.total, 0),
  };
}

/** Exam clock: whole milliseconds left, never below 0. */
export const remainingMs = (startedAt: number, now: number, minutes: number): number =>
  Math.max(0, startedAt + minutes * 60_000 - now);

export const timeUp = (startedAt: number, now: number, minutes: number): boolean =>
  remainingMs(startedAt, now, minutes) === 0;
