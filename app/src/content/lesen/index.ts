import { validateLesenShape } from './rules.ts';
import type { LesenSet } from './types.ts';

const files = import.meta.glob<unknown>('./lesen-*.json', { eager: true, import: 'default' });
const problems: string[] = [];
const loaded: LesenSet[] = [];
for (const [path, raw] of Object.entries(files)) {
  const errs = validateLesenShape(raw, path.replace('./', ''));
  if (errs.length) problems.push(...errs);
  else loaded.push(raw as LesenSet);
}
// A malformed file fails the build/app start loudly (like the QST sets).
if (problems.length) throw new Error(`Ungültige Lesen-Sets:\n${problems.join('\n')}`);

export const lesenSets: LesenSet[] = loaded.sort((a, b) => a.number - b.number);
export { checkLesen, validateLesenShape } from './rules.ts';
export type * from './types.ts';
export { LESEN_COUNTS, LESEN_MINUTES } from './types.ts';
