/** Level config (docs/ARCHITECTURE.md §3.1): which topics a level teaches and which sets practise them. */

export type LevelId = 'a1-1' | 'a1-2' | 'a2-1' | 'a2-2' | 'b1-1' | 'b1-2' | 'dtz';

export interface Topic {
  /** Stable inside the level. */
  id: string;
  /** Lesson number in the Einfach gut volume (1–12), if the topic is a lesson. */
  lesson?: number;
  /** German learning content, not translated. */
  title: string;
  /** Short German hint: what is inside. */
  hint?: string;
  /** Question set ids (e.g. `a2-03`) that practise this topic. Empty = "coming soon". */
  sets: string[];
}

export interface LevelConfig {
  id: LevelId;
  /** Display label, e.g. `A2.2`. */
  label: string;
  /** `course` = Integrationskurs module, `exam` = DTZ. */
  kind: 'course' | 'exam';
  /** true while the topic list is not taken from docs/curriculum-einfach-gut.md. */
  provisional: boolean;
  topics: Topic[];
}
