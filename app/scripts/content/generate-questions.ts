// "Gemini generates, Claude accepts". See docs/content-generation.md.
//   npm run content -- generate a2-06            ask Gemini, check, write drafts/
//   npm run content -- assemble a2-06 --reject q003,q017   write the question set
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkAll, validateShape } from '../../src/content/questions/rules.ts';
import type { FrozenLock, QuestionSet } from '../../src/content/questions/types.ts';
import {
  assemble,
  type Brief,
  type Candidate,
  fingerprint,
  formProblems,
  LANGS,
} from './pipeline.ts';

const GENERATOR = process.env.GEMINI_GENERATOR ?? 'gemini-4-neon-high';
const CHECKER = process.env.GEMINI_CHECKER ?? 'gemini-4-carbon-medium';
/** How many more candidates than needed we ask for, to survive rejection. */
const SPARE = 1.4;
const ROUNDS = 3;

const root = join(import.meta.dirname, '../..');
const questionsDir = join(root, 'src/content/questions');
const draftsDir = join(root, 'drafts');
const readJson = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;

/** One non-interactive Gemini call in an empty folder: it can only read the prompt. */
function askGemini<T>(model: string, prompt: string, schema: object): T {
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

const str = { type: 'string' };
const list = (properties: Record<string, object>) => ({
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: { type: 'object', properties, required: Object.keys(properties) },
    },
  },
  required: ['items'],
});

type Generated = Omit<Candidate, 'key' | 'topic' | 'problems'>;

/** Themes and vocabulary from the DTZ style passport; the rest of it is about exam parts. */
function passportVocabulary(): string {
  const path = join(root, '../docs/dtz-style-passport.md');
  if (!existsSync(path)) return '';
  const section = readFileSync(path, 'utf8').match(/^## 6\.[\s\S]*?(?=^## )/m)?.[0];
  return section
    ? `\nThemen und Wortschatz zur Orientierung (kein Pflichtwortschatz):\n${section}`
    : '';
}

function generationPrompt(brief: Brief, topic: Brief['topics'][number], n: number, used: string[]) {
  return `Du schreibst Multiple-Choice-Aufgaben zur deutschen Grammatik, Niveau ${brief.level}, für einen Integrationskurs (Vorbereitung auf den DTZ). Benutze keine Werkzeuge.

Schreibe ${n} Aufgaben zum Thema "${topic.name}": ${topic.focus}

${brief.notes ?? ''}

Regeln:
- Eigene Sätze aus dem Alltag (Arbeit, Wohnen, Behörde, Arzt, Familie, Einkaufen, Verkehr). Nichts aus Prüfungen, Modelltests oder Lehrbüchern kopieren.
- "text": höchstens 80 Zeichen, meist ein Satz mit genau einer Lücke "___".
- "answers": genau 4 verschiedene Optionen, jede höchstens 30 Zeichen.
- "correct": Nummer 1-4. GENAU EINE Option ist richtig. Die anderen drei müssen eindeutig falsch sein (Grammatik oder klarer Kontext). Wenn z. B. mehrere Modalverben passen könnten, muss der Satz die Bedeutung eindeutig machen.
- Wortschatz nicht über ${brief.level}.
- "explanation": 1-2 kurze Sätze, warum die Antwort richtig ist, in sechs Sprachen: de (einfaches Deutsch), en, ru, tr, ar, es. Deutsche Beispielwörter bleiben deutsch.
- Keine zwei Aufgaben mit demselben Verb und Satzmuster.
${used.length ? `- Diese Sätze gibt es schon, nicht wiederholen:\n${used.join('\n')}` : ''}${passportVocabulary()}`;
}

/** Marks a candidate the second model has not seen yet. */
const UNCHECKED = 'unchecked';

/** Blind second pass: another model solves the questions without seeing the key. */
function solve(candidates: Candidate[]) {
  const tasks = candidates.map((c) => ({ key: c.key, text: c.text, answers: c.answers }));
  const out = askGemini<{ items: { key: string; acceptable: number[]; problem: string }[] }>(
    CHECKER,
    `Du bist ein strenger Prüfer für Deutsch als Zweitsprache. Benutze keine Werkzeuge.
Für jede Aufgabe: "acceptable" = Nummern (1-4) ALLER Optionen, die in der Lücke grammatisch korrekt und sinnvoll sind. Prüfe jede Option einzeln. "problem" = Fehler oder unnatürliches Deutsch im Aufgabensatz, sonst leerer String.
${JSON.stringify(tasks)}`,
    list({
      key: str,
      acceptable: { type: 'array', items: { type: 'integer' } },
      problem: str,
    }),
  );
  for (const c of candidates) {
    c.problems = [];
    const verdict = out.items.find((v) => v.key === c.key);
    if (!verdict) c.problems.push('checker: no verdict');
    else if (verdict.acceptable.length !== 1 || verdict.acceptable[0] !== c.correct)
      c.problems.push(`checker: acceptable [${verdict.acceptable}], key ${c.correct}`);
    else if (verdict.problem.trim()) c.problems.push(`checker: ${verdict.problem.trim()}`);
  }
}

function existingSets(exceptId?: string): QuestionSet[] {
  return readdirSync(questionsDir)
    .filter((f) => f.endsWith('.json') && f !== 'frozen.lock.json')
    .map((f) => readJson<QuestionSet>(join(questionsDir, f)))
    .filter((s) => s.id !== exceptId);
}

/** Compact list for the reviewer: no translations, to keep review cheap. */
function reviewText(candidates: Candidate[]): string {
  return candidates
    .filter((c) => !c.problems.length)
    .map((c) => {
      const options = c.answers.map((a, i) => (i + 1 === c.correct ? `*${a}` : a)).join(' | ');
      return `${c.key} [${c.topic}] ${c.text}\n    ${options}\n    DE: ${c.explanation.de}\n    RU: ${c.explanation.ru}`;
    })
    .join('\n');
}

function generate(brief: Brief) {
  mkdirSync(draftsDir, { recursive: true });
  const draftPath = join(draftsDir, `${brief.id}.json`);
  const candidates = existsSync(draftPath) ? readJson<Candidate[]>(draftPath) : [];
  const seen = new Set(existingSets(brief.id).flatMap((s) => s.questions.map(fingerprint)));
  for (const c of candidates) seen.add(fingerprint(c));

  const save = () => writeFileSync(draftPath, `${JSON.stringify(candidates, null, 2)}\n`);
  const checkPending = () => {
    const pending = candidates.filter((c) => c.problems.includes(UNCHECKED));
    if (!pending.length) return;
    solve(pending);
    save();
  };
  checkPending();

  for (const topic of brief.topics) {
    const wanted = Math.ceil(topic.count * SPARE);
    for (let round = 0; round < ROUNDS; round++) {
      const mine = candidates.filter((c) => c.topic === topic.name);
      const missing = wanted - mine.filter((c) => !c.problems.length).length;
      if (missing <= 0) break;
      console.log(`${topic.name}: asking ${GENERATOR} for ${missing}`);
      const properties = {
        text: str,
        answers: { type: 'array', items: str },
        correct: { type: 'integer' },
        explanation: {
          type: 'object',
          properties: Object.fromEntries(LANGS.map((l) => [l, str])),
          required: LANGS,
        },
      };
      const used = mine.map((c) => c.text);
      const batch = askGemini<{ items: Generated[] }>(
        GENERATOR,
        generationPrompt(brief, topic, missing, used),
        list(properties),
      ).items.map((g, i): Candidate => {
        const key = `q${String(candidates.length + i + 1).padStart(3, '0')}`;
        const c: Candidate = { ...g, key, topic: topic.name, problems: [] };
        c.problems = formProblems(c, seen);
        seen.add(fingerprint(c));
        return c;
      });
      for (const c of batch) if (!c.problems.length) c.problems = [UNCHECKED];
      candidates.push(...batch);
      save();
      checkPending();
    }
  }

  writeFileSync(join(draftsDir, `${brief.id}.review.txt`), `${reviewText(candidates)}\n`);
  for (const c of candidates.filter((c) => c.problems.length))
    console.log(`rejected ${c.key}: ${c.problems.join('; ')}`);
  for (const t of brief.topics) {
    const ok = candidates.filter((c) => c.topic === t.name && !c.problems.length).length;
    console.log(`${t.name}: ${ok} accepted, ${t.count} needed`);
  }
  console.log(
    `\nReview drafts/${brief.id}.review.txt, then: npm run content -- assemble ${brief.id} --reject …`,
  );
}

function write(brief: Brief, rejected: Set<string>) {
  const candidates = readJson<Candidate[]>(join(draftsDir, `${brief.id}.json`));
  const set = assemble(brief, candidates, rejected);
  const lock = readJson<FrozenLock>(join(questionsDir, 'frozen.lock.json'));
  const errors = [
    ...validateShape(set, brief.id),
    ...checkAll([...existingSets(brief.id), set], lock)
      .filter((i) => i.level === 'error')
      .map((i) => i.message),
  ];
  if (errors.length) throw new Error(errors.join('\n'));
  const file = join(questionsDir, `${brief.id}-${brief.slug}.json`);
  if (existsSync(file) && readJson<QuestionSet>(file).frozen)
    throw new Error(`${file} is frozen (QST-06)`);
  writeFileSync(file, `${JSON.stringify(set, null, 2)}\n`);
  console.log(
    `Wrote ${file}. Next: npx biome format --write ${file}; npm run check:questions; npm test`,
  );
}

const [command, id, ...rest] = process.argv.slice(2);
if ((command !== 'generate' && command !== 'assemble') || !id) {
  console.error('Usage: npm run content -- <generate|assemble> <set id> [--reject q001,q002]');
  process.exit(1);
}
const brief = readJson<Brief>(join(import.meta.dirname, 'briefs', `${id}.json`));
if (command === 'generate') generate(brief);
else {
  const at = rest.indexOf('--reject');
  // PowerShell turns "a,b" into two arguments, so take everything after the flag.
  const keys = at < 0 ? [] : rest.slice(at + 1).flatMap((a) => a.split(/[ ,]+/));
  write(brief, new Set(keys.filter(Boolean)));
}
