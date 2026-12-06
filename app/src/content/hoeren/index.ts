import { validateHoerenShape } from './rules.ts';
import type { HoerenSet } from './types.ts';

const files = import.meta.glob<unknown>('./hoeren-*.json', { eager: true, import: 'default' });
const problems: string[] = [];
const loaded: HoerenSet[] = [];
for (const [path, raw] of Object.entries(files)) {
  const errs = validateHoerenShape(raw, path.replace('./', ''));
  if (errs.length) problems.push(...errs);
  else loaded.push(raw as HoerenSet);
}
if (problems.length) throw new Error(`Ungültige Hören-Sets:\n${problems.join('\n')}`);

export const hoerenSets: HoerenSet[] = loaded.sort((a, b) => a.number - b.number);
export { checkHoeren, validateHoerenShape } from './rules.ts';
export type * from './types.ts';
export { HOEREN_ITEMS, HOEREN_MINUTES, HOEREN_TRACKS, VOICES } from './types.ts';
