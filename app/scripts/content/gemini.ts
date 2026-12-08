// One non-interactive Gemini call through the Antigravity CLI (subscription, no API key).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const GENERATOR = process.env.GEMINI_GENERATOR ?? 'gemini-4-neon-high';
export const CHECKER = process.env.GEMINI_CHECKER ?? 'gemini-4-carbon-medium';

/** Runs in an empty folder: Gemini can only read the prompt. */
export function askGemini<T>(model: string, prompt: string, schema: object): T {
  if (!model.startsWith('gemini-')) throw new Error(`Not a Gemini model: ${model}`);
  const args = ['-p', prompt, '--model', model, '--output-format', 'json'];
  args.push('--json-schema', JSON.stringify(schema), '--sandbox', '--print-timeout', '20m');
  let last = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const cwd = mkdtempSync(join(tmpdir(), 'agy-content-'));
    const run = spawnSync('agy', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    try {
      const result = JSON.parse(run.stdout) as { status: string; structured_output?: T };
      if (result.status === 'SUCCESS' && result.structured_output) return result.structured_output;
      last = run.stdout.slice(0, 500);
      // Retrying cannot help until the subscription quota resets.
      if (/quota reached/i.test(run.stdout)) throw new Error(`Gemini quota is used up.\n${last}`);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Gemini quota')) throw error;
      last = run.error?.message ?? `${run.stdout}${run.stderr}`.slice(0, 500);
    }
  }
  throw new Error(`Gemini call failed. Is "agy" installed and signed in?\n${last}`);
}

/** Themes and vocabulary from the DTZ style passport; the rest of it is about exam parts. */
export function passportVocabulary(): string {
  const path = join(import.meta.dirname, '../../../docs/dtz-style-passport.md');
  if (!existsSync(path)) return '';
  const section = readFileSync(path, 'utf8').match(/^## 6\.[\s\S]*?(?=^## )/m)?.[0];
  return section
    ? `\nThemen und Wortschatz zur Orientierung (kein Pflichtwortschatz):\n${section}`
    : '';
}
