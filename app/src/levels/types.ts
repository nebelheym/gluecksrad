/** Level config (docs/ARCHITECTURE.md §3.1): which topics a level teaches and which sets practise them. */

export type LevelId = 'a1-1' | 'a1-2' | 'a2-1' | 'a2-2' | 'b1-1' | 'b1-2' | 'dtz';

export interface Topic {
  /** Stable inside the level. */
  id: string;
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
  /** true until the topic list is taken from the Einfach gut plan. */
  provisional: boolean;
  topics: Topic[];
}
