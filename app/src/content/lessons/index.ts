import { questionSets } from '../questions/index.ts';
import { checkLesson, validateLessonShape } from './rules.ts';
import type { Lesson } from './types.ts';

const files = import.meta.glob<unknown>('./*.json', { eager: true, import: 'default' });

const problems: string[] = [];
const loaded: Lesson[] = [];
for (const [path, raw] of Object.entries(files)) {
  const file = path.replace('./', '');
  const errs = validateLessonShape(raw, file);
  if (errs.length) problems.push(...errs);
  else {
    const l = raw as Lesson;
    const bad = checkLesson(l, questionSets).filter((i) => i.level === 'error');
    if (bad.length) problems.push(...bad.map((i) => i.message));
    else loaded.push(l);
  }
}
// A malformed lesson fails the build/app start loudly (LSN-01).
if (problems.length) throw new Error(`Ungültige Lektionen:\n${problems.join('\n')}`);

/** Latest version of every lesson, ordered by level and lesson number. */
export const lessons: Lesson[] = loaded
  .filter((l) => !loaded.some((o) => o.id === l.id && o.version > l.version))
  .sort((a, b) => a.level.localeCompare(b.level) || a.lesson - b.lesson);

export const lessonFor = (level: string, lesson: number | undefined): Lesson | undefined =>
  lessons.find((l) => l.level === level && l.lesson === lesson);

export const getLesson = (id: string | undefined) => lessons.find((l) => l.id === id);

export { checkLesson, uncoveredReport, validateLessonShape } from './rules.ts';
export type * from './types.ts';
