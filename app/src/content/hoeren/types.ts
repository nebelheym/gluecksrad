/**
 * LH-03/LH-04: Hören sets. The transcript is the source, the audio is made from it by `npm run audio:generate`
 * (Piper, ahead of time). Texts are German and never translated; explanations carry the languages.
 */
import type { ExplanationLang } from '../questions/types.ts';

/** thorsten and kerstin are Piper voices; thorsten2 is Thorsten with shifted pitch and speed. */
export type Voice = 'thorsten' | 'kerstin' | 'thorsten2';
export const VOICES: readonly Voice[] = ['thorsten', 'kerstin', 'thorsten2'];

export interface Line {
  /** key in the track's `speakers` */
  who: string;
  text: string;
}

export interface Track {
  /** also the file name of the audio: `<id>.mp3` */
  id: string;
  title: string;
  speakers: Record<string, { name: string; voice: Voice }>;
  lines: Line[];
  /** false until a human has checked the German of the transcript */
  transcriptReviewed: boolean;
  /** false until a human has listened to the audio */
  audioReviewed: boolean;
}

export interface HoerenItem {
  id: string;
  type: 'mc3' | 'richtigFalsch' | 'zuordnung';
  /** id of the track the item belongs to */
  track: string;
  text: string;
  options?: string[];
  /** mc3: a|b|c · richtigFalsch: richtig|falsch · zuordnung: a–f */
  correct: string;
  explanation: Partial<Record<ExplanationLang, string>>;
  explanationReviewed: ExplanationLang[];
}

export interface HoerenTeil {
  teil: 1 | 2 | 3 | 4;
  title: string;
  /** the task instruction as on the exam, German */
  aufgabe: string;
  tracks: Track[];
  /** Teil 4: the statements a–f the speakers are matched to */
  statements?: { id: string; text: string }[];
  items: HoerenItem[];
}

export interface HoerenSet {
  id: string;
  number: number;
  version: number;
  title: string;
  /** false until a human has checked the German */
  reviewed: boolean;
  teile: HoerenTeil[];
}

/** Items per part on the exam: 4, 5, 8, 3 = 20; tracks per part: 4, 5, 4, 1 */
export const HOEREN_ITEMS = [4, 5, 8, 3] as const;
export const HOEREN_TRACKS = [4, 5, 4, 1] as const;
/** Minutes for the whole Hören exam */
export const HOEREN_MINUTES = 25;
