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
}

export interface Settings {
  excludeWheel: boolean;
  sound: boolean;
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
}
