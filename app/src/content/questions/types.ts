/** QST-01: one question set = one JSON file in this folder. */

export type ExplanationLang = 'de' | 'en' | 'ru' | 'tr' | 'ar' | 'es';
export const EXPLANATION_LANGS: readonly ExplanationLang[] = ['de', 'en', 'ru', 'tr', 'ar', 'es'];

export interface Question {
  /** Stable inside the set; never reused. */
  id: string;
  /** German, at most 80 characters (QST-02). */
  text: string;
  /** Exactly four options, in the original (Blooket) order. */
  answers: [string, string, string, string];
  /** 1–4, refers to the original order of `answers`. */
  correct: 1 | 2 | 3 | 4;
  /** Seconds. */
  timeLimit: number;
  topic: string;
  type?: string;
  /** Short explanation per language (QST-05). German and Russian are the core. */
  explanation: Partial<Record<ExplanationLang, string>>;
  /** Languages whose explanation a human has checked. */
  explanationReviewed: ExplanationLang[];
  /** false until a human has checked the German. */
  reviewed: boolean;
}

export interface QuestionSet {
  /** Stable, e.g. `a2-03`. */
  id: string;
  number: number;
  level: 'A2' | 'B1';
  version: number;
  title: string;
  description: string;
  blooketMode: string;
  source: string;
  /** Date the set was uploaded to Blooket, or null. */
  frozen: string | null;
  questions: Question[];
}

/** QST-06: per set id, `[questionId, correct]` in order. */
export interface FrozenLock {
  sets: Record<string, [string, number][]>;
}
