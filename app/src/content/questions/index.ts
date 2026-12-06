import frozenLock from './frozen.lock.json';
import { validateShape } from './rules.ts';
import type { FrozenLock, QuestionSet } from './types.ts';

const files = import.meta.glob<unknown>('./*.json', { eager: true, import: 'default' });

const problems: string[] = [];
const loaded: QuestionSet[] = [];
for (const [path, raw] of Object.entries(files)) {
  if (path.endsWith('frozen.lock.json')) continue;
  const errs = validateShape(raw, path.replace('./', ''));
  if (errs.length) problems.push(...errs);
  else loaded.push(raw as QuestionSet);
}
// A malformed file fails the build/app start loudly (QST-01).
if (problems.length) throw new Error(`Ungültige Fragensets:\n${problems.join('\n')}`);

/** All sets, ordered by level, number, version. */
export const questionSets: QuestionSet[] = loaded.sort(
  (a, b) => a.level.localeCompare(b.level) || a.number - b.number || a.version - b.version,
);
export const lock = frozenLock as unknown as FrozenLock;
export { checkAll, checkSet, validateShape } from './rules.ts';
export type * from './types.ts';
