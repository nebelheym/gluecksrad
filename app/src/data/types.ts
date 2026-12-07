import type { Part, TimerConfig } from '../lib/timer';

/** Record types of the device storage (docs/ARCHITECTURE.md §6.2). Every record has id/createdAt/deviceId. */

export interface RecordBase {
  /** crypto.randomUUID(), or the old id when imported from the old site */
  id: string;
  /** ISO time */
  createdAt: string;
  /** UUID of the device that created the record */
  deviceId: string;
}

export interface Student {
  id: string;
  name: string;
  present: boolean;
}

export interface ClassRecord extends RecordBase {
  name: string;
  students: Student[];
  /** names called by the wheel, newest last */
  history: string[];
  /** ids of students taken out of the wheel in this round */
  wheelExcl: string[];
  /** ids of students who already spoke in the current Sprechen round (SPK-01) */
  spoken: string[];
}

export interface Settings {
  excludeWheel: boolean;
  sound: boolean;
  /** ignore the system "reduce motion" setting: full spin and confetti */
  fullMotion?: boolean;
  /** Teil 2 text topics edited by the teacher; missing or empty = the built-in list */
  textTopics?: string[];
  /** Sprechen: timer settings per part (SPK-05); missing = defaults */
  timers: Partial<Record<Part, TimerConfig>>;
  /** Sprechen: do not draw anyone twice before everybody has spoken (SPK-01) */
  noRepeat: boolean;
}

/** Content of localStorage `startklar_v1`. */
export interface StartklarState {
  v: 1;
  deviceId: string;
  activeClassId: string;
  classes: ClassRecord[];
  settings: Settings;
}

/**
 * One attempt in the append-only log (stage 2, IndexedDB). Only the type lives here for now;
 * the log itself arrives with the QST module.
 */
export interface Attempt extends RecordBase {
  setId: string;
  setVersion: number;
  questionId: string;
  answer: string;
  correct: boolean;
  /** LSN-02.6: where the answer was given (lesson practice); used for achievements later. */
  lessonId?: string;
  topicId?: string;
  /** Exercise type, e.g. `gap_free` (LSN-02). */
  exType?: string;
}
