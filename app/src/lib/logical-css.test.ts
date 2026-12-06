import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

// RTL rule (CLAUDE.md): only logical properties/utilities, never left/right ones.
const FORBIDDEN =
  /(?<![\w-])(?:-?(?:ml|mr|pl|pr|left|right)-[\w[\]./%-]+|text-(?:left|right)|rounded-(?:l|r|tl|tr|bl|br)(?:-[\w[\]]+)?(?![\w-])|border-[lr](?:-[\w[\]]+)?(?![\w-]))(?![\w-])|margin-(?:left|right)|padding-(?:left|right)|text-align:\s*(?:left|right)|(?<![\w-])(?:left|right):/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(tsx?|css)$/.test(f) && !/\.test\./.test(f) ? [p] : [];
  });
}

it('src/ contains no physical left/right CSS', () => {
  const root = join(import.meta.dirname, '..');
  const bad = files(root).filter((f) => FORBIDDEN.test(readFileSync(f, 'utf8')));
  expect(bad).toEqual([]);
});
