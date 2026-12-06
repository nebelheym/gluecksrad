/** Shape and content rules for Lesen sets (LH-02, LH-04). Self-contained so the check script runs it with Node. */
import type { Issue } from '../questions/rules.ts';
import { LESEN_COUNTS, type LesenSet } from './types.ts';

const LANGS = ['de', 'en', 'ru', 'tr', 'ar', 'es'];
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const MATERIAL_KINDS = ['wegweiser', 'anzeigen', 'texte', 'broschuere', 'brief'];
const TYPES = ['mc3', 'richtigFalsch', 'zuordnung', 'luecke'];

/** Form of the file; returns Russian messages (empty = ok). */
export function validateLesenShape(raw: unknown, file = 'набор Lesen'): string[] {
  const errs: string[] = [];
  if (!isObj(raw)) return [`${file}: файл не является объектом`];
  for (const k of ['id', 'title'])
    if (!isStr(raw[k]) || raw[k] === '') errs.push(`${file}: поле «${k}» — нужна непустая строка`);
  if (!Number.isInteger(raw.number)) errs.push(`${file}: поле «number» — нужно целое число`);
  if (!Number.isInteger(raw.version)) errs.push(`${file}: поле «version» — нужно целое число`);
  if (typeof raw.reviewed !== 'boolean') errs.push(`${file}: поле «reviewed» — нужно true/false`);
  if (!Array.isArray(raw.teile) || raw.teile.length !== 5) {
    errs.push(`${file}: поле «teile» — нужно ровно 5 частей`);
    return errs;
  }
  raw.teile.forEach((t: unknown, ti: number) => {
    const w = `${file}, Teil ${ti + 1}`;
    if (!isObj(t)) {
      errs.push(`${w}: не объект`);
      return;
    }
    if (t.teil !== ti + 1) errs.push(`${w}: поле «teil» должно быть ${ti + 1}`);
    if (!isStr(t.title) || !isStr(t.aufgabe)) errs.push(`${w}: нужны строки «title» и «aufgabe»`);
    if (!isObj(t.material) || !MATERIAL_KINDS.includes(t.material.kind as string))
      errs.push(`${w}: «material.kind» — одно из ${MATERIAL_KINDS.join(', ')}`);
    if (!Array.isArray(t.items)) {
      errs.push(`${w}: «items» — нужен массив`);
      return;
    }
    t.items.forEach((it: unknown, ii: number) => {
      const x = `${w}, задание ${ii + 1}`;
      if (!isObj(it)) {
        errs.push(`${x}: не объект`);
        return;
      }
      if (!isStr(it.id) || it.id === '') errs.push(`${x}: «id» — нужна строка`);
      if (!TYPES.includes(it.type as string))
        errs.push(`${x}: «type» — одно из ${TYPES.join(', ')}`);
      if (!isStr(it.text)) errs.push(`${x}: «text» — нужна строка`);
      if (!isStr(it.correct)) errs.push(`${x}: «correct» — нужна строка`);
      if (
        !isObj(it.explanation) ||
        !Object.entries(it.explanation).every(([l, v]) => LANGS.includes(l) && isStr(v))
      )
        errs.push(`${x}: «explanation» — объект {язык: текст}`);
      if (!Array.isArray(it.explanationReviewed)) errs.push(`${x}: «explanationReviewed» — список`);
    });
  });
  return errs;
}

/** Content rules for a set that passed the shape check. */
export function checkLesen(set: LesenSet): Issue[] {
  const out: Issue[] = [];
  const err = (message: string) => out.push({ level: 'error', message });
  const warn = (message: string) => out.push({ level: 'warning', message });
  const L = `Lesen #${set.number}`;
  const ids = new Set<string>();

  set.teile.forEach((t, ti) => {
    const w = `${L}, Teil ${t.teil}`;
    const want = LESEN_COUNTS[ti];
    if (t.items.length !== want) err(`${w}: заданий ${t.items.length}, нужно ${want}`);
    const m = t.material;
    const adIds = m.kind === 'anzeigen' ? m.ads.map((a) => a.id) : [];
    const textIds = m.kind === 'texte' ? m.texts.map((x) => x.id) : [];
    if (t.teil === 2 && (m.kind !== 'anzeigen' || adIds.length !== 8))
      err(`${w}: нужен материал «anzeigen» из 8 объявлений a–h`);
    if (t.teil === 3 && (m.kind !== 'texte' || textIds.length !== 3))
      err(`${w}: нужен материал «texte» из 3 текстов`);

    t.items.forEach((it, ii) => {
      const x = `${w}, задание ${ii + 1}`;
      if (ids.has(it.id)) err(`${x}: повтор id «${it.id}»`);
      ids.add(it.id);
      if (it.type === 'mc3' || it.type === 'luecke') {
        if (it.options?.length !== 3 || it.options.some((o) => !o.trim()))
          err(`${x}: нужно ровно 3 непустых варианта`);
        else if (new Set(it.options).size !== 3) err(`${x}: варианты повторяются`);
        if (!['a', 'b', 'c'].includes(it.correct))
          err(`${x}: correct = «${it.correct}», нужно a, b или c`);
      } else if (it.type === 'richtigFalsch') {
        if (!['richtig', 'falsch'].includes(it.correct))
          err(`${x}: correct = «${it.correct}», нужно richtig или falsch`);
      } else if (it.type === 'zuordnung') {
        if (!(it.correct === 'X' || adIds.includes(it.correct)))
          err(`${x}: correct = «${it.correct}» — нет такого объявления и это не X`);
      }
      const expectedType = ['mc3', 'zuordnung', undefined, 'richtigFalsch', 'luecke'][ti];
      if (expectedType && it.type !== expectedType)
        err(`${x}: тип «${it.type}», в этой части нужен «${expectedType}»`);
      if (t.teil === 3 && !textIds.includes(it.ref ?? ''))
        err(`${x}: «ref» не указывает на текст A–C`);
      if (it.type === 'luecke') {
        const letter = m.kind === 'brief' ? m.paragraphs.join('\n') : '';
        if (!it.gap || !letter.includes(`{${it.gap}}`))
          err(`${x}: в письме нет пропуска {${it.gap}}`);
      }
      if (!Object.values(it.explanation).some((v) => v?.trim())) err(`${x}: нет объяснения`);
      else {
        if (!it.explanation.de) warn(`${x}: нет объяснения на немецком`);
        if (!it.explanation.ru) warn(`${x}: нет объяснения на русском`);
      }
    });
    if (t.teil === 2 && !t.items.some((i) => i.correct === 'X'))
      warn(`${w}: нет ни одной ситуации с ответом X`);
  });
  if (!set.reviewed) warn(`${L}: reviewed: false (немецкий не проверен человеком)`);
  return out;
}
