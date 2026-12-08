// "Gemini generates, Claude accepts" for lessons (LSN). See docs/content-generation.md.
//   npm run content:lesson -- generate b1-1-l03
//   npm run content:lesson -- assemble b1-1-l03 --reject x003,x017
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkLesson, validateLessonShape } from '../../src/content/lessons/rules.ts';
import type { Lesson } from '../../src/content/lessons/types.ts';
import type { QuestionSet } from '../../src/content/questions/types.ts';
import { askGemini, CHECKER, GENERATOR, passportVocabulary } from './gemini.ts';
import {
  assembleLesson,
  type ExerciseBrief,
  itemKey,
  judge,
  type LessonBrief,
  type LessonCandidate,
  lessonFormProblems,
  lessonReview,
  type RawItem,
  type Verdict,
} from './lesson-pipeline.ts';
import { LANGS } from './pipeline.ts';

const SPARE = 1.5;
const ROUNDS = 3;
const UNCHECKED = 'unchecked';

const root = join(import.meta.dirname, '../..');
const lessonsDir = join(root, 'src/content/lessons');
const questionsDir = join(root, 'src/content/questions');
const draftsDir = join(root, 'drafts');
const readJson = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
const jsonIn = <T>(dir: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.json') && f !== 'frozen.lock.json')
    .map((f) => readJson<T>(join(dir, f)));

const str = { type: 'string' };
const int = { type: 'integer' };
const arr = (items: object) => ({ type: 'array', items });
const obj = (properties: Record<string, object>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
});
const list = (properties: Record<string, object>) => obj({ items: arr(obj(properties)) });

const explanation = obj(Object.fromEntries(LANGS.map((l) => [l, str])));

const SHAPES: Record<ExerciseBrief['type'], { fields: Record<string, object>; rules: string }> = {
  choice: {
    fields: { text: str, options: arr(str), correct: int },
    rules:
      '"text": Satz mit einer Lücke "___", höchstens 80 Zeichen. "options": 3 oder 4 verschiedene Optionen. "correct": Nummer ab 1. GENAU EINE Option ist richtig.',
  },
  gap_bank: {
    fields: { text: str, answers: arr(arr(str)) },
    rules:
      '"text": ein Satz mit "___" an jeder Lücke (meist genau eine). "answers": pro Lücke eine Liste ALLER Wörter aus dem Kasten, die dort richtig sind, genau so geschrieben wie im Kasten. Der Satz muss so eindeutig sein, dass möglichst nur ein Wort passt.',
  },
  gap_free: {
    fields: { text: str, hint: str, answers: arr(arr(str)) },
    rules:
      '"text": ein Satz mit "___" an jeder Lücke (die Lücke kann auch nur eine Endung sein). "hint": was der Schüler braucht, z. B. "(werden)" oder "(schnell)", damit genau eine Lösung möglich ist; sonst leer. "answers": pro Lücke eine Liste aller richtigen Eingaben.',
  },
  transform: {
    fields: { text: str, cue: str, answers: arr(str) },
    rules:
      '"text": Ausgangssatz oder zwei kurze Sätze, die umgeformt werden. "cue": das zu benutzende Wort oder Muster. "answers": ALLE richtigen Lösungssätze, auch alle möglichen Wortstellungen (z. B. Nebensatz zuerst und Nebensatz danach). Die Aufgabe muss so eng sein, dass es nur wenige Lösungen gibt.',
  },
  build: {
    fields: { chunks: arr(str), answers: arr(str) },
    rules:
      '"chunks": 4 bis 7 Satzteile in richtiger Reihenfolge, ohne Punkt am Ende; Großschreibung nur, wo das Wort immer groß ist, und am Satzanfang. "answers": alle ANDEREN richtigen Reihenfolgen genau derselben Teile als ganze Sätze (leere Liste, wenn es keine gibt).',
  },
  match: {
    fields: { prompt: str, answer: str },
    rules:
      '"prompt": linke Hälfte, "answer": rechte Hälfte. Jede linke Hälfte darf inhaltlich und grammatisch NUR zu ihrer eigenen rechten Hälfte passen; verschiedene Situationen in jedem Paar.',
  },
};

function generationPrompt(
  brief: LessonBrief,
  topic: string,
  ex: ExerciseBrief,
  n: number,
  used: string[],
) {
  return `Du schreibst Übungen zu einem Deutschkurs, Niveau ${brief.level.slice(0, 2).toUpperCase()}, Integrationskurs (Vorbereitung auf den DTZ). Benutze keine Werkzeuge.

Schreibe ${n} Aufgaben-Items zum Thema "${topic}": ${ex.focus ?? ''}
Übungsform: ${ex.instruction ?? ex.type}${ex.example ? `\nBeispiel für die Form: ${ex.example}` : ''}${ex.bank ? `\nWörter im Kasten: ${ex.bank.join(', ')}` : ''}

${brief.notes ?? ''}

Format:
${SHAPES[ex.type].rules}

Regeln:
- Eigene Sätze aus dem Alltag. Nichts aus Prüfungen, Modelltests oder Lehrbüchern kopieren.
- Wortschatz nicht über dem Niveau.
- "explanation": 1-2 kurze Sätze, warum die Lösung richtig ist, in sechs Sprachen: de (einfaches Deutsch), en, ru, tr, ar, es. Deutsche Beispielwörter bleiben deutsch.
${used.length ? `- Diese Sätze gibt es schon, nicht wiederholen:\n${used.join('\n')}` : ''}${passportVocabulary()}`;
}

/** Blind second pass: another model solves the items without seeing the key. */
function solve(ex: ExerciseBrief, pending: LessonCandidate[]) {
  let tasks: object[];
  let ask: string;
  let field: Record<string, object>;
  let rights: string[] = [];
  const head = `Du bist ein strenger Prüfer für Deutsch als Zweitsprache. Benutze keine Werkzeuge.
Übung: ${ex.instruction ?? ex.type}${ex.example ? ` Beispiel: ${ex.example}` : ''}
Für jede Aufgabe "problem" = Fehler oder unnatürliches Deutsch in der Aufgabe, sonst leerer String.`;
  switch (ex.type) {
    case 'choice':
      tasks = pending.map((c) => ({ key: c.key, text: c.item.text, options: c.item.options }));
      ask =
        '"acceptable" = Nummern (ab 1) ALLER Optionen, die grammatisch richtig und sinnvoll sind.';
      field = { acceptable: arr(int) };
      break;
    case 'match':
      rights = pending.map((c) => c.item.answer as string).sort((a, b) => a.localeCompare(b));
      tasks = pending.map((c) => ({ key: c.key, left: c.item.prompt }));
      ask = `"acceptable" = Nummern ALLER rechten Hälften, die zur linken Hälfte grammatisch und inhaltlich passen. Rechte Hälften:\n${rights.map((r, i) => `${i + 1}. ${r}`).join('\n')}`;
      field = { acceptable: arr(int) };
      break;
    case 'gap_bank':
      tasks = pending.map((c) => ({ key: c.key, text: c.item.text }));
      ask = `"gaps" = pro Lücke eine Liste ALLER Wörter aus dem Kasten, die dort richtig und sinnvoll sind. Kasten: ${ex.bank?.join(', ')}`;
      field = { gaps: arr(arr(str)) };
      break;
    case 'gap_free':
      tasks = pending.map((c) => ({ key: c.key, text: c.item.text, hint: c.item.hint }));
      ask =
        '"gaps" = pro Lücke eine Liste ALLER richtigen Eingaben (nur das, was in die Lücke kommt).';
      field = { gaps: arr(arr(str)) };
      break;
    case 'transform':
      tasks = pending.map((c) => ({ key: c.key, text: c.item.text, cue: c.item.cue }));
      ask = '"sentences" = ALLE richtigen Lösungssätze, auch alle üblichen Wortstellungen.';
      field = { sentences: arr(str) };
      break;
    case 'build':
      tasks = pending.map((c) => ({
        key: c.key,
        parts: [...(c.item.chunks ?? [])].sort((a, b) => a.localeCompare(b)),
      }));
      ask =
        '"sentences" = ALLE richtigen und natürlichen Sätze, die genau alle diese Teile benutzen.';
      field = { sentences: arr(str) };
      break;
  }
  const out = askGemini<{ items: Verdict[] }>(
    CHECKER,
    `${head}\n${ask}\n${JSON.stringify(tasks)}`,
    list({ key: str, ...field, problem: str }),
  );
  for (const c of pending)
    judge(
      ex,
      c,
      out.items.find((v) => v.key === c.key),
      rights,
    );
}

const lessonFile = (id: string) => join(lessonsDir, `${id}.json`);

/** Sentences that already exist, so Gemini does not repeat them. */
function existingTexts(): string[] {
  const sets = jsonIn<QuestionSet>(questionsDir).flatMap((s) => s.questions.map((q) => q.text));
  const lessons = jsonIn<Lesson>(lessonsDir).flatMap((l) =>
    l.topics.flatMap((t) =>
      t.exercises.flatMap((e) =>
        ((e.type === 'match' ? e.pairs : (e.items ?? [])) as Partial<RawItem>[]).map(
          (i) => i.text ?? i.prompt ?? i.chunks?.join(' ') ?? '',
        ),
      ),
    ),
  );
  return [...sets, ...lessons];
}

function generate(brief: LessonBrief) {
  mkdirSync(draftsDir, { recursive: true });
  const draftPath = join(draftsDir, `${brief.id}.json`);
  const candidates = existsSync(draftPath) ? readJson<LessonCandidate[]>(draftPath) : [];
  const seen = new Set(existingTexts().map((text) => itemKey({ text })));
  for (const c of candidates) seen.add(itemKey(c.item));
  const save = () => writeFileSync(draftPath, `${JSON.stringify(candidates, null, 2)}\n`);

  for (const topic of brief.topics)
    for (const ex of topic.exercises) {
      if (ex.from) continue;
      const mine = () => candidates.filter((c) => c.exercise === ex.id);
      const checkPending = () => {
        const pending = mine().filter((c) => c.problems.includes(UNCHECKED));
        if (!pending.length) return;
        solve(ex, pending);
        save();
      };
      checkPending();
      const wanted = Math.ceil((ex.count ?? 0) * SPARE);
      for (let round = 0; round < ROUNDS; round++) {
        const ok = mine().filter((c) => !c.problems.length).length;
        // After the first round only the really needed number matters.
        if (ok >= (round ? (ex.count ?? 0) : wanted)) break;
        const missing = wanted - ok;
        console.log(`${ex.id} (${ex.type}): asking ${GENERATOR} for ${missing}`);
        const used = mine().map((c) => c.item.text ?? c.item.prompt ?? c.item.chunks?.join(' '));
        const batch = askGemini<{ items: RawItem[] }>(
          GENERATOR,
          generationPrompt(brief, topic.title, ex, missing, used as string[]),
          list({ ...SHAPES[ex.type].fields, explanation }),
        ).items.map((item, i): LessonCandidate => {
          const key = `x${String(candidates.length + i + 1).padStart(3, '0')}`;
          const problems = lessonFormProblems(ex, item, seen);
          seen.add(itemKey(item));
          return { key, exercise: ex.id, item, problems: problems.length ? problems : [UNCHECKED] };
        });
        candidates.push(...batch);
        save();
        checkPending();
      }
    }

  writeFileSync(join(draftsDir, `${brief.id}.review.txt`), `${lessonReview(brief, candidates)}\n`);
  for (const c of candidates.filter((c) => c.problems.length))
    console.log(`rejected ${c.key} ${c.exercise}: ${c.problems.join('; ')}`);
  for (const ex of brief.topics.flatMap((t) => t.exercises).filter((e) => !e.from)) {
    const ok = candidates.filter((c) => c.exercise === ex.id && !c.problems.length).length;
    console.log(`${ex.id} (${ex.type}): ${ok} accepted, ${ex.count} needed`);
  }
}

function write(brief: LessonBrief, rejected: Set<string>) {
  const draft = join(draftsDir, `${brief.id}.json`);
  const candidates = existsSync(draft) ? readJson<LessonCandidate[]>(draft) : [];
  const file = lessonFile(brief.id);
  const existing = existsSync(file) ? readJson<Lesson>(file) : undefined;
  const lesson = assembleLesson(brief, candidates, rejected, existing);
  const errors = [
    ...validateLessonShape(lesson, brief.id),
    ...checkLesson(lesson, jsonIn<QuestionSet>(questionsDir))
      .filter((i) => i.level === 'error')
      .map((i) => i.message),
  ];
  if (errors.length) throw new Error(errors.join('\n'));
  writeFileSync(file, `${JSON.stringify(lesson, null, 2)}\n`);
  console.log(
    `Wrote ${file}. Next: npx biome format --write ${file}; npm run check:questions; npm test`,
  );
}

const [command, id, ...rest] = process.argv.slice(2);
if ((command !== 'generate' && command !== 'assemble') || !id) {
  console.error(
    'Usage: npm run content:lesson -- <generate|assemble> <lesson id> [--reject x001,x002]',
  );
  process.exit(1);
}
// The brief of an added round of exercises may carry a suffix: b1-1-l02-forms.json.
const brief = readJson<LessonBrief>(join(import.meta.dirname, 'briefs', `${id}.json`));
if (command === 'generate') generate(brief);
else {
  const at = rest.indexOf('--reject');
  // PowerShell turns "a,b" into two arguments, so take everything after the flag.
  const keys = at < 0 ? [] : rest.slice(at + 1).flatMap((a) => a.split(/[ ,]+/));
  write(brief, new Set(keys.filter(Boolean)));
}
