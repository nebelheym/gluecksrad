import type { LevelConfig, LevelId } from './types.ts';

const files = import.meta.glob<LevelConfig>('./*.json', { eager: true, import: 'default' });

const ORDER: LevelId[] = ['a1-1', 'a1-2', 'a2-1', 'a2-2', 'b1-1', 'b1-2', 'dtz'];

export const levels: LevelConfig[] = Object.values(files).sort(
  (a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id),
);

export const DEFAULT_LEVEL: LevelId = 'a2-2';
/** Sets that no topic lists yet land here, so new sets are never invisible. */
export const FALLBACK_LEVEL: LevelId = 'a2-2';

export const getLevel = (id: string | undefined): LevelConfig | undefined =>
  levels.find((l) => l.id === id);

export type * from './types.ts';
