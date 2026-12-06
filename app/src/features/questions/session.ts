import type { Question, QuestionSet } from '../../content/questions';
import { cryptoInt, type Rng } from '../../lib/random';

export function shuffle<T>(arr: readonly T[], rng: Rng = cryptoInt): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

export interface Item {
  question: Question;
  /** `order[displayPosition]` = original answer index (0–3). */
  order: number[];
}

/** Questions in set order (or the given subset), with options shuffled for display (QST-07.5). */
export function buildSession(set: QuestionSet, only?: string[], rng: Rng = cryptoInt): Item[] {
  const qs = only ? set.questions.filter((q) => only.includes(q.id)) : set.questions;
  return qs.map((question) => ({ question, order: shuffle([0, 1, 2, 3], rng) }));
}

/** The attempt to record: the answer number refers to the original order. */
export function judge(item: Item, displayPosition: number): { answer: string; correct: boolean } {
  const original = item.order[displayPosition] ?? 0;
  return { answer: String(original + 1), correct: original + 1 === item.question.correct };
}

export const correctPosition = (item: Item): number =>
  item.order.indexOf(item.question.correct - 1);
