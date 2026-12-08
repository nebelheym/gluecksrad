// QST-02 / QST-06: `npm run check:questions`. Report in Russian; exit 1 on errors.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkHoeren, validateHoerenShape } from '../src/content/hoeren/rules.ts';
import type { HoerenSet } from '../src/content/hoeren/types.ts';
import { checkLesen, validateLesenShape } from '../src/content/lesen/rules.ts';
import type { LesenSet } from '../src/content/lesen/types.ts';
import { checkLesson, uncoveredReport, validateLessonShape } from '../src/content/lessons/rules.ts';
import type { Lesson } from '../src/content/lessons/types.ts';
import { checkAll, validateShape } from '../src/content/questions/rules.ts';
import type { FrozenLock, QuestionSet } from '../src/content/questions/types.ts';

const dir = join(import.meta.dirname, '../src/content/questions');
const lock = JSON.parse(readFileSync(join(dir, 'frozen.lock.json'), 'utf8')) as FrozenLock;
const sets: QuestionSet[] = [];
let shapeErrors = 0;
for (const f of readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'frozen.lock.json')) {
  const raw = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const errs = validateShape(raw, f);
  for (const e of errs) console.error(`ОШИБКА  ${e}`);
  shapeErrors += errs.length;
  if (!errs.length) sets.push(raw);
}
// Lesen sets (LH-02): same report, no freeze yet
const lesenDir = join(import.meta.dirname, '../src/content/lesen');
const lesen: LesenSet[] = [];
for (const f of readdirSync(lesenDir).filter((f) => f.endsWith('.json'))) {
  const raw = JSON.parse(readFileSync(join(lesenDir, f), 'utf8'));
  const errs = validateLesenShape(raw, f);
  for (const e of errs) console.error(`ОШИБКА  ${e}`);
  shapeErrors += errs.length;
  if (!errs.length) lesen.push(raw);
}
// Hören sets (LH-04): transcripts beside audio; audio without transcript is an error
const hoerenDir = join(import.meta.dirname, '../src/content/hoeren');
const audioDir = join(import.meta.dirname, '../public/audio/hoeren');
const audioFiles = existsSync(audioDir)
  ? readdirSync(audioDir)
      .filter((f) => f.endsWith('.mp3'))
      .map((f) => f.replace(/\.mp3$/, ''))
  : [];
const hoeren: HoerenSet[] = [];
for (const f of readdirSync(hoerenDir).filter(
  (f) => f.startsWith('hoeren-') && f.endsWith('.json'),
)) {
  const raw = JSON.parse(readFileSync(join(hoerenDir, f), 'utf8'));
  const errs = validateHoerenShape(raw, f);
  for (const e of errs) console.error(`ОШИБКА  ${e}`);
  shapeErrors += errs.length;
  if (!errs.length) hoeren.push(raw);
}
const hoerenIssues = hoeren.flatMap((s) =>
  checkHoeren(
    s,
    audioFiles.filter((f) => f.startsWith(`${s.id}-`)),
  ),
);
// Lessons (LSN-05): references to QST sets, gaps, box, pairs; uncovered QST questions as warnings
const lessonDir = join(import.meta.dirname, '../src/content/lessons');
const lessons: Lesson[] = [];
for (const f of readdirSync(lessonDir).filter((f) => f.endsWith('.json'))) {
  const raw = JSON.parse(readFileSync(join(lessonDir, f), 'utf8'));
  const errs = validateLessonShape(raw, f);
  for (const e of errs) console.error(`ОШИБКА  ${e}`);
  shapeErrors += errs.length;
  if (!errs.length) lessons.push(raw);
}
const lessonIssues = [
  ...lessons.flatMap((l) => checkLesson(l, sets)),
  ...uncoveredReport(lessons, sets),
];
const issues = [
  ...checkAll(sets, lock),
  ...lessonIssues,
  ...lesen.flatMap((s) => checkLesen(s)),
  ...hoerenIssues,
];
const errors = issues.filter((i) => i.level === 'error');
const warnings = issues.filter((i) => i.level === 'warning');
for (const i of errors) console.error(`ОШИБКА  ${i.message}`);
for (const i of warnings) console.warn(`предупреждение  ${i.message}`);
console.log(
  `\nНаборов: ${sets.length} (QST) + ${lesen.length} (Lesen) + ${hoeren.length} (Hören), уроков: ${lessons.length}. ${errors.length + shapeErrors} ошибок, ${warnings.length} предупреждений.`,
);
process.exit(errors.length + shapeErrors > 0 ? 1 : 0);
