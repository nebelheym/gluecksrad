/** Types of the Sprechen content (SPK-06). All texts are German and are never translated. */

export interface Leitpunkt {
  id: string;
  text: string;
}

export interface Zusatzfrage {
  id: string;
  /** id of the Leitpunkt the question belongs to */
  leitpunkt: string;
  text: string;
  /** false until the user has checked the German */
  reviewed: boolean;
}

export interface Teil1Content {
  leitpunkte: Leitpunkt[];
  zusatzfragen: Zusatzfrage[];
}

export interface Teil2Thema {
  id: string;
  /** folder in `images/` (key of `images/manifest.json`) */
  photoSet: string;
  title: string;
  /** questions about the candidate's own experience */
  fragen: string[];
  reviewed: boolean;
}

export interface Teil2Content {
  /** prompts shown under the photo */
  einleitung: string[];
  themen: Teil2Thema[];
}

export interface Situation {
  id: string;
  title: string;
  aufgabe: string;
  leitpunkte: string[];
  reviewed: boolean;
}

export interface Teil3Content {
  situationen: Situation[];
}

export type RedemittelGroup =
  | 'vorschlagen'
  | 'zustimmen'
  | 'ablehnen'
  | 'nachfragen'
  | 'zusammenfassen';

export type RedemittelContent = { reviewed: boolean } & Record<RedemittelGroup, string[]>;

/** Teil 2 without photos: topics to describe from the imagination (carried over from the old site). */
export interface TextThemenContent {
  reviewed: boolean;
  themen: string[];
}

export interface SprechenContent {
  teil1: Teil1Content;
  teil2: Teil2Content;
  teil3: Teil3Content;
  redemittel: RedemittelContent;
  textThemen: TextThemenContent;
}

/** `images/manifest.json` of the photo sets */
export type PhotoManifest = Record<string, { title: string; files: string[] }>;
