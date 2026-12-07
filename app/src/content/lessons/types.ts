/** LSN-01: one Einfach gut lesson = one JSON file in this folder (docs/spec/lessons.md). */
import type { ExplanationLang } from '../questions/types.ts';

export type LessonLevel = 'a1-1' | 'a1-2' | 'a2-1' | 'a2-2' | 'b1-1' | 'b1-2';

/** LSN-02, wave 1. */
export type ExerciseType = 'choice' | 'gap_bank' | 'gap_free' | 'transform' | 'match' | 'build';
export const EXERCISE_TYPES: readonly ExerciseType[] = [
  'choice',
  'gap_bank',
  'gap_free',
  'transform',
  'match',
  'build',
];

/** Marks a gap in `text`. */
export const GAP = '___';

export interface Explained {
  explanation: Partial<Record<ExplanationLang, string>>;
  explanationReviewed: ExplanationLang[];
  /** false until a human has checked the German. */
  reviewed: boolean;
}

interface ItemBase extends Explained {
  /** Stable inside the exercise; never reused. */
  id: string;
}

export interface ChoiceItem extends ItemBase {
  text: string;
  /** 2–4 options (richtig/falsch = 2). */
  options: string[];
  /** 1-based, refers to `options`. */
  correct: number;
}

export interface GapItem extends ItemBase {
  /** German sentence with one `___` per gap. */
  text: string;
  /** Per gap: accepted answers, the first is shown as the solution. */
  answers: string[][];
  /** gap_free only: e.g. `(schnell)`. */
  hint?: string;
}

export interface TransformItem extends ItemBase {
  /** The sentence to rewrite. */
  text: string;
  /** What to use, e.g. `obwohl`. */
  cue?: string;
  /** Accepted full sentences, the first is shown as the solution. */
  answers: string[];
}

export interface BuildItem extends ItemBase {
  /** Parts in the correct order; shown shuffled. */
  chunks: string[];
  /** Other correct sentences (word orders), besides `chunks` joined by spaces. */
  answers?: string[];
}

export interface MatchPair extends ItemBase {
  prompt: string;
  answer: string;
}

/** LSN-01.6: questions of a QST set used as a `choice` exercise (not copied). */
export interface FromSet {
  set: string;
  /** All questions of the set with this `topic`… */
  topic?: string;
  /** …or exactly these question ids. */
  ids?: string[];
}

interface ExerciseBase {
  /** Stable inside the lesson. */
  id: string;
  /** German, a verb from the textbook: "Ergänzen Sie." */
  instruction: string;
  /** A solved first item, shown above. */
  example?: string;
}

export interface ChoiceExercise extends ExerciseBase {
  type: 'choice';
  items?: ChoiceItem[];
  from?: FromSet;
}
export interface GapBankExercise extends ExerciseBase {
  type: 'gap_bank';
  /** Words in the box, distractors included; a word may be used more than once. */
  bank: string[];
  items: GapItem[];
}
export interface GapFreeExercise extends ExerciseBase {
  type: 'gap_free';
  items: GapItem[];
}
export interface TransformExercise extends ExerciseBase {
  type: 'transform';
  items: TransformItem[];
}
export interface BuildExercise extends ExerciseBase {
  type: 'build';
  items: BuildItem[];
}
export interface MatchExercise extends ExerciseBase {
  type: 'match';
  pairs: MatchPair[];
  /** Right-hand distractors. */
  extra?: string[];
}

export type Exercise =
  | ChoiceExercise
  | GapBankExercise
  | GapFreeExercise
  | TransformExercise
  | BuildExercise
  | MatchExercise;

export interface LessonTopic {
  /** Stable inside the lesson. */
  id: string;
  /** German. */
  title: string;
  kind: 'grammar' | 'vocab';
  exercises: Exercise[];
}

export interface Lesson {
  /** e.g. `b1-1-l01`. */
  id: string;
  level: LessonLevel;
  /** Lesson number in the Einfach gut volume. */
  lesson: number;
  version: number;
  /** German. */
  title: string;
  source: string;
  topics: LessonTopic[];
}
