/**
 * LSN-01 shape validation and LSN-05 content rules.
 * Self-contained (type imports only) so the check script can run it with plain Node.
 */
import type { Issue } from '../questions/rules.ts';
import type { QuestionSet } from '../questions/types.ts';
import { EXERCISE_TYPES, type Exercise, GAP, type Lesson } from './types.ts';

const LEVELS = ['a1-1', 'a1-2', 'a2-1', 'a2-2', 'b1-1', 'b1-2'];
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const strArr = (v: unknown, min = 1): v is string[] =>
  Array.isArray(v) && v.length >= min && v.every(isStr);

/** LSN-01: does the file match the type? Russian messages, empty = ok. */
export function validateLessonShape(raw: unknown, file = 'урок'): string[] {
  const errs: string[] = [];
  if (!isObj(raw)) return [`${file}: файл не является объектом`];
  const need = (where: string, k: string, ok: boolean, what: string) => {
    if (!ok) errs.push(`${where}: поле «${k}» — ${what}`);
  };
  need(file, 'id', isStr(raw.id) && raw.id !== '', 'нужна непустая строка');
  need(file, 'level', LEVELS.includes(raw.level as string), `нужно одно из ${LEVELS.join(', ')}`);
  need(file, 'lesson', Number.isInteger(raw.lesson), 'нужно целое число');
  need(file, 'version', Number.isInteger(raw.version) && (raw.version as number) >= 1, 'целое ≥ 1');
  need(file, 'title', isStr(raw.title), 'нужна строка');
  need(file, 'source', isStr(raw.source), 'нужна строка');
  if (!Array.isArray(raw.topics) || !raw.topics.length) {
    errs.push(`${file}: поле «topics» — нужен непустой массив`);
    return errs;
  }
  raw.topics.forEach((t: unknown, ti: number) => {
    const tw = `${file}, тема ${ti + 1}`;
    if (!isObj(t)) {
      errs.push(`${tw}: не объект`);
      return;
    }
    need(tw, 'id', isStr(t.id) && t.id !== '', 'нужна непустая строка');
    need(tw, 'title', isStr(t.title), 'нужна строка');
    need(tw, 'kind', t.kind === 'grammar' || t.kind === 'vocab', 'grammar или vocab');
    if (!Array.isArray(t.exercises) || !t.exercises.length) {
      errs.push(`${tw}: поле «exercises» — нужен непустой массив`);
      return;
    }
    t.exercises.forEach((e: unknown, ei: number) => {
      const ew = `${tw}, упражнение ${ei + 1}`;
      if (!isObj(e)) {
        errs.push(`${ew}: не объект`);
        return;
      }
      need(ew, 'id', isStr(e.id) && e.id !== '', 'нужна непустая строка');
      need(ew, 'instruction', isStr(e.instruction) && e.instruction !== '', 'нужна строка');
      need(ew, 'type', EXERCISE_TYPES.includes(e.type as never), EXERCISE_TYPES.join(' / '));
      const list = (e.type === 'match' ? e.pairs : e.items) as unknown;
      if (e.type === 'choice' && list === undefined) {
        need(ew, 'from', isObj(e.from) && isStr(e.from.set), 'нужны items или from');
        return;
      }
      if (!Array.isArray(list)) {
        errs.push(`${ew}: нужен массив пунктов`);
        return;
      }
      if (e.type === 'gap_bank') need(ew, 'bank', strArr(e.bank, 2), 'нужно ≥ 2 слов');
      list.forEach((it: unknown, ii: number) => {
        const iw = `${ew}, пункт ${ii + 1}`;
        if (!isObj(it)) {
          errs.push(`${iw}: не объект`);
          return;
        }
        need(iw, 'id', isStr(it.id) && it.id !== '', 'нужна непустая строка');
        need(iw, 'explanation', isObj(it.explanation), 'нужен объект по языкам');
        need(iw, 'explanationReviewed', strArr(it.explanationReviewed, 0), 'нужен массив языков');
        need(iw, 'reviewed', typeof it.reviewed === 'boolean', 'нужно true/false');
        switch (e.type) {
          case 'choice':
            need(iw, 'text', isStr(it.text), 'нужна строка');
            need(iw, 'options', strArr(it.options, 2) && it.options.length <= 4, '2–4 строки');
            need(iw, 'correct', Number.isInteger(it.correct), 'нужен номер варианта');
            break;
          case 'gap_bank':
          case 'gap_free':
            need(iw, 'text', isStr(it.text), 'нужна строка');
            need(
              iw,
              'answers',
              Array.isArray(it.answers) && it.answers.every((a: unknown) => strArr(a)),
              'нужен массив по пропускам, в каждом ≥ 1 строки',
            );
            break;
          case 'transform':
            need(iw, 'text', isStr(it.text), 'нужна строка');
            need(iw, 'answers', strArr(it.answers), 'нужен список предложений');
            break;
          case 'build':
            need(iw, 'chunks', strArr(it.chunks), 'нужен список частей');
            break;
          case 'match':
            need(iw, 'prompt', isStr(it.prompt), 'нужна строка');
            need(iw, 'answer', isStr(it.answer), 'нужна строка');
            break;
        }
      });
    });
  });
  return errs;
}

const gaps = (text: string) => text.split(GAP).length - 1;
const loose = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[,.!?]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

function itemsOf(e: Exercise) {
  return e.type === 'match' ? e.pairs : (e.items ?? []);
}

/** LSN-05 for one lesson. `sets` = all QST sets (for `from`). */
export function checkLesson(lesson: Lesson, sets: QuestionSet[]): Issue[] {
  const out: Issue[] = [];
  const name = `Урок ${lesson.id}`;
  const err = (message: string) => out.push({ level: 'error', message: `${name}, ${message}` });
  const warn = (message: string) => out.push({ level: 'warning', message: `${name}, ${message}` });
  const topicIds = new Set<string>();
  const exIds = new Set<string>();
  let unreviewed = 0;
  let freeInput = false;
  for (const t of lesson.topics) {
    if (topicIds.has(t.id)) err(`тема «${t.id}»: повтор id`);
    topicIds.add(t.id);
    if (t.exercises.length < 2) warn(`тема «${t.title}»: одно упражнение (нужны разные типы)`);
    for (const e of t.exercises) {
      const w = `тема «${t.title}», упражнение «${e.id}»`;
      if (exIds.has(e.id)) err(`${w}: повтор id упражнения`);
      exIds.add(e.id);
      if (e.type === 'gap_free' || e.type === 'transform' || e.type === 'build') freeInput = true;
      if (e.type === 'choice' && e.from) {
        const set = sets.find((s) => s.id === e.from?.set);
        if (!set) err(`${w}: набор «${e.from.set}» не найден`);
        else if (e.from.ids) {
          for (const id of e.from.ids)
            if (!set.questions.some((q) => q.id === id)) err(`${w}: нет вопроса «${id}»`);
        } else if (!e.from.topic) err(`${w}: в from нужен topic или ids`);
        else if (!set.questions.some((q) => q.topic === e.from?.topic))
          err(`${w}: в наборе «${set.id}» нет темы «${e.from.topic}»`);
      }
      const items = itemsOf(e);
      if (e.type === 'match') {
        if (items.length < 3) err(`${w}: меньше 3 пар`);
        const ls = e.pairs.map((p) => p.prompt);
        const rs = [...e.pairs.map((p) => p.answer), ...(e.extra ?? [])];
        if (new Set(ls).size !== ls.length || new Set(rs).size !== rs.length)
          err(`${w}: повтор в парах`);
      }
      const ids = new Set<string>();
      items.forEach((it, i) => {
        const iw = `${w}, пункт ${i + 1}`;
        if (ids.has(it.id)) err(`${iw}: повтор id`);
        ids.add(it.id);
        if (!Object.values(it.explanation).some((x) => x?.trim())) err(`${iw}: нет объяснения`);
        else if (!it.explanation.de || !it.explanation.ru) warn(`${iw}: нет объяснения DE или RU`);
        if (!it.reviewed) unreviewed++;
      });
      switch (e.type) {
        case 'choice':
          for (const [i, it] of (e.items ?? []).entries()) {
            const iw = `${w}, пункт ${i + 1}`;
            if (it.correct < 1 || it.correct > it.options.length)
              err(`${iw}: correct вне вариантов`);
            if (new Set(it.options.map(loose)).size !== it.options.length)
              err(`${iw}: повтор варианта (или различие только в написании)`);
          }
          break;
        case 'gap_bank':
        case 'gap_free':
          for (const [i, it] of e.items.entries()) {
            const iw = `${w}, пункт ${i + 1}`;
            if (gaps(it.text) !== it.answers.length || !it.answers.length)
              err(`${iw}: пропусков ${gaps(it.text)}, ответов ${it.answers.length}`);
            if (it.answers.some((a) => a.some((x) => !x.trim()))) err(`${iw}: пустой ответ`);
            if (e.type === 'gap_bank')
              for (const a of it.answers)
                if (!a.some((x) => e.bank.includes(x)))
                  err(`${iw}: верного слова «${a[0]}» нет в рамке`);
          }
          if (e.type === 'gap_bank') {
            const right = new Set(e.items.flatMap((it) => it.answers.flat()));
            const bl = e.bank.map(loose);
            if (new Set(bl).size !== bl.length)
              warn(`${w}: в рамке слова, различимые только написанием`);
            if (e.bank.every((b) => right.has(b))) warn(`${w}: в рамке нет лишних слов`);
          }
          break;
        case 'transform':
          for (const [i, it] of e.items.entries())
            if (it.answers.some((a) => !a.trim())) err(`${w}, пункт ${i + 1}: пустой ответ`);
          break;
        case 'build':
          for (const [i, it] of e.items.entries())
            if (it.chunks.length < 3) err(`${w}, пункт ${i + 1}: меньше 3 частей`);
          break;
      }
    }
  }
  if (!freeInput) warn('нет упражнений со свободным вводом (форма, Umformen, сборка)');
  if (unreviewed) warn(`${unreviewed} пунктов с reviewed: false`);
  return out;
}

/** LSN-05.2 / LSN-07.3: QST questions no lesson refers to, per set (warning, not error). */
export function uncoveredReport(lessons: Lesson[], sets: QuestionSet[]): Issue[] {
  const covered = new Set<string>();
  for (const l of lessons)
    for (const t of l.topics)
      for (const e of t.exercises)
        if (e.type === 'choice' && e.from) {
          const set = sets.find((s) => s.id === e.from?.set);
          for (const q of set?.questions ?? [])
            if (e.from.ids ? e.from.ids.includes(q.id) : q.topic === e.from.topic)
              covered.add(`${set?.id}#${q.id}`);
        }
  const out: Issue[] = [];
  for (const s of sets) {
    const left = s.questions.filter((q) => !covered.has(`${s.id}#${q.id}`));
    if (left.length && left.length < s.questions.length)
      out.push({
        level: 'warning',
        message: `Набор ${s.id}: ${left.length} вопросов не входят ни в один урок — набор остаётся в списке целиком (${[...new Set(left.map((q) => q.topic))].join(', ')})`,
      });
  }
  return out;
}
