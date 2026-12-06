/**
 * QST-01 shape validation and QST-02 content rules.
 * Self-contained (type imports only) so the check script can run it with plain Node.
 */
import type { FrozenLock, QuestionSet } from './types.ts';

export const MAX_TEXT = 80;
export const MAX_ANSWER = 30;
export const TIME_MIN = 5;
export const TIME_MAX = 300;
export const MAX_SAME_TOPIC_RUN = 3;
const LANGS = ['de', 'en', 'ru', 'tr', 'ar', 'es'];

export interface Issue {
  level: 'error' | 'warning';
  /** Russian, human-readable (QST-02.4). */
  message: string;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

/** QST-01: does the file match the type? Returns Russian error messages (empty = ok). */
export function validateShape(raw: unknown, file = 'набор'): string[] {
  const errs: string[] = [];
  if (!isObj(raw)) return [`${file}: файл не является объектом`];
  const need = (k: string, ok: boolean, what: string) => {
    if (!ok) errs.push(`${file}: поле «${k}» — ${what}`);
  };
  need('id', isStr(raw.id) && raw.id !== '', 'нужна непустая строка');
  need('number', Number.isInteger(raw.number), 'нужно целое число');
  need('level', raw.level === 'A2' || raw.level === 'B1', 'нужно A2 или B1');
  need('version', Number.isInteger(raw.version) && (raw.version as number) >= 1, 'нужно целое ≥ 1');
  for (const k of ['title', 'description', 'blooketMode', 'source'])
    need(k, isStr(raw[k]), 'нужна строка');
  need('frozen', raw.frozen === null || isStr(raw.frozen), 'нужна дата-строка или null');
  if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
    errs.push(`${file}: поле «questions» — нужен непустой массив`);
    return errs;
  }
  raw.questions.forEach((q: unknown, i: number) => {
    const where = `${file}, вопрос ${i + 1}`;
    if (!isObj(q)) {
      errs.push(`${where}: не объект`);
      return;
    }
    const n = (k: string, ok: boolean, what: string) => {
      if (!ok) errs.push(`${where}: поле «${k}» — ${what}`);
    };
    n('id', isStr(q.id) && q.id !== '', 'нужна непустая строка');
    n('text', isStr(q.text), 'нужна строка');
    n(
      'answers',
      Array.isArray(q.answers) && q.answers.length === 4 && q.answers.every(isStr),
      `нужно ровно 4 строки (сейчас ${Array.isArray(q.answers) ? q.answers.length : 'не массив'})`,
    );
    n(
      'correct',
      Number.isInteger(q.correct) && (q.correct as number) >= 1 && (q.correct as number) <= 4,
      'нужно число 1–4',
    );
    n('timeLimit', typeof q.timeLimit === 'number', 'нужно число секунд');
    n('topic', isStr(q.topic), 'нужна строка');
    n('type', q.type === undefined || isStr(q.type), 'нужна строка');
    n(
      'explanation',
      isObj(q.explanation) &&
        Object.entries(q.explanation).every(([l, v]) => LANGS.includes(l) && isStr(v)),
      'нужен объект {язык: текст} с языками de/en/ru/tr/ar/es',
    );
    n(
      'explanationReviewed',
      Array.isArray(q.explanationReviewed) && q.explanationReviewed.every((l) => LANGS.includes(l)),
      'нужен список языков',
    );
    n('reviewed', typeof q.reviewed === 'boolean', 'нужно true/false');
  });
  return errs;
}

const label = (s: QuestionSet) => `${s.level} #${s.number}`;

/** QST-02 + QST-06 rules for a set that already passed validateShape. */
export function checkSet(set: QuestionSet, lock?: FrozenLock): Issue[] {
  const out: Issue[] = [];
  const err = (message: string) => out.push({ level: 'error', message });
  const warn = (message: string) => out.push({ level: 'warning', message });
  const L = label(set);
  const ids = new Set<string>();

  set.questions.forEach((q, i) => {
    const w = `${L}, вопрос ${i + 1}`;
    if (q.text.length > MAX_TEXT)
      err(`${w}: текст ${q.text.length} символов (максимум ${MAX_TEXT})`);
    if (q.answers.length !== 4) err(`${w}: вариантов ${q.answers.length}, нужно ровно 4`);
    q.answers.forEach((a, j) => {
      if (a.trim() === '') err(`${w}: вариант ${j + 1} пустой`);
      else if (a.length > MAX_ANSWER)
        warn(`${w}: вариант ${j + 1} длиннее ${MAX_ANSWER} символов (${a.length})`);
    });
    const norm = q.answers.map((a) => a.trim()).filter(Boolean);
    if (new Set(norm).size !== norm.length) err(`${w}: есть повторяющиеся варианты`);
    if (![1, 2, 3, 4].includes(q.correct)) err(`${w}: correct = ${q.correct}, нужно 1–4`);
    if (q.timeLimit < TIME_MIN || q.timeLimit > TIME_MAX)
      err(`${w}: timeLimit ${q.timeLimit} с вне диапазона ${TIME_MIN}–${TIME_MAX}`);
    if (!Object.values(q.explanation).some((v) => v && v.trim() !== ''))
      err(`${w}: нет объяснения ни на одном языке`);
    else {
      if (!q.explanation.de) warn(`${w}: нет объяснения на немецком`);
      if (!q.explanation.ru) warn(`${w}: нет объяснения на русском`);
    }
    if (ids.has(q.id)) err(`${w}: повтор id «${q.id}»`);
    ids.add(q.id);
  });

  // correct-answer distribution
  const n = set.questions.length;
  const even = Math.ceil(n / 4);
  const counts = [1, 2, 3, 4].map((p) => set.questions.filter((q) => q.correct === p).length);
  counts.forEach((c, p) => {
    if (Math.abs(c - even) > 2)
      warn(`${L}: правильный ответ №${p + 1} у ${c} вопросов из ${n} (ожидается около ${even})`);
  });

  // topics must be mixed
  let run = 1;
  for (let i = 1; i < n; i++) {
    const cur = set.questions[i];
    const prev = set.questions[i - 1];
    run = cur && prev && cur.topic === prev.topic ? run + 1 : 1;
    if (run === MAX_SAME_TOPIC_RUN + 1)
      warn(
        `${L}, вопрос ${i + 1}: больше ${MAX_SAME_TOPIC_RUN} вопросов подряд по теме «${cur?.topic}»`,
      );
  }

  const unreviewed = set.questions.filter((q) => !q.reviewed).length;
  if (unreviewed > 0) warn(`${L}: ${unreviewed} из ${n} вопросов с reviewed: false`);

  // QST-06 freeze
  if (set.frozen) {
    const fp = lock?.sets[set.id];
    if (!fp) err(`${L}: набор заморожен (${set.frozen}), но в frozen.lock.json нет отпечатка`);
    else {
      if (fp.length !== n)
        err(`${L}: заморожен — число вопросов изменилось (было ${fp.length}, стало ${n})`);
      fp.forEach(([id, correct], i) => {
        const q = set.questions[i];
        if (!q) return;
        if (q.id !== id)
          err(
            `${L}, вопрос ${i + 1}: заморожен — порядок изменился (было «${id}», стало «${q.id}»)`,
          );
        else if (q.correct !== correct)
          err(
            `${L}, вопрос ${i + 1}: заморожен — правильный ответ изменился (было ${correct}, стало ${q.correct})`,
          );
      });
    }
  }
  return out;
}

/** Cross-set checks: unique set ids. */
export function checkAll(sets: QuestionSet[], lock?: FrozenLock): Issue[] {
  const out = sets.flatMap((s) => checkSet(s, lock));
  const seen = new Set<string>();
  for (const s of sets) {
    const key = `${s.id}@${s.version}`;
    if (seen.has(key))
      out.push({
        level: 'error',
        message: `${label(s)}: повтор id набора «${s.id}» версии ${s.version}`,
      });
    seen.add(key);
  }
  return out;
}
