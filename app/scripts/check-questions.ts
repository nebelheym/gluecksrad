// QST-02 / QST-06: `npm run check:questions`. Report in Russian; exit 1 on errors.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkLesen, validateLesenShape } from '../src/content/lesen/rules.ts';
import type { LesenSet } from '../src/content/lesen/types.ts';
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
const issues = [...checkAll(sets, lock), ...lesen.flatMap((s) => checkLesen(s))];
const errors = issues.filter((i) => i.level === 'error');
const warnings = issues.filter((i) => i.level === 'warning');
for (const i of errors) console.error(`ОШИБКА  ${i.message}`);
for (const i of warnings) console.warn(`предупреждение  ${i.message}`);
console.log(
  `\nНаборов: ${sets.length} (QST) + ${lesen.length} (Lesen). ${errors.length + shapeErrors} ошибок, ${warnings.length} предупреждений.`,
);
process.exit(errors.length + shapeErrors > 0 ? 1 : 0);
