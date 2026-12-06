/** LH-02: Lesen sets. Texts are German and are never translated; explanations carry the languages. */
import type { ExplanationLang } from '../questions/types.ts';

export type LesenType = 'mc3' | 'richtigFalsch' | 'zuordnung' | 'luecke';

export interface LesenItem {
  id: string;
  type: LesenType;
  /** question / situation / statement; empty for a `luecke` (the gap is in the letter) */
  text: string;
  /** mc3 and luecke: exactly three answers, shown as a, b, c */
  options?: string[];
  /** luecke: number of the gap, written `{n}` in the letter */
  gap?: number;
  /** Teil 3: id of the text the item belongs to */
  ref?: string;
  /** mc3/luecke: a|b|c · richtigFalsch: richtig|falsch · zuordnung: a–h or X */
  correct: string;
  explanation: Partial<Record<ExplanationLang, string>>;
  explanationReviewed: ExplanationLang[];
}

export type Material =
  | { kind: 'wegweiser'; title: string; rows: { label: string; text: string }[] }
  | { kind: 'anzeigen'; title: string; ads: { id: string; title: string; text: string }[] }
  | { kind: 'texte'; texts: { id: string; title: string; body: string }[] }
  | { kind: 'broschuere'; title: string; paragraphs: string[] }
  | { kind: 'brief'; paragraphs: string[] };

export interface LesenTeil {
  teil: 1 | 2 | 3 | 4 | 5;
  title: string;
  /** the task instruction as on the exam, German */
  aufgabe: string;
  material: Material;
  items: LesenItem[];
}

export interface LesenSet {
  id: string;
  number: number;
  version: number;
  title: string;
  /** false until a human has checked the German */
  reviewed: boolean;
  teile: LesenTeil[];
}

/** Items per part on the exam (LH spec): 5, 5, 6, 3, 6 = 25. */
export const LESEN_COUNTS = [5, 5, 6, 3, 6] as const;
/** Minutes for the whole Lesen exam */
export const LESEN_MINUTES = 45;
