/** Shape and content rules for Hören sets (LH-03, LH-04). Self-contained so the check script runs it with Node. */
import type { Issue } from '../questions/rules.ts';
import { GENRES, HOEREN_ITEMS, HOEREN_TRACKS, type HoerenSet, VOICES } from './types.ts';

const LANGS = ['de', 'en', 'ru', 'tr', 'ar', 'es'];
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

export function validateHoerenShape(raw: unknown, file = 'набор Hören'): string[] {
  const errs: string[] = [];
  const add = (m: string) => void errs.push(m);
  if (!isObj(raw)) return [`${file}: файл не является объектом`];
  for (const k of ['id', 'title'])
    if (!isStr(raw[k]) || raw[k] === '') add(`${file}: поле «${k}» — нужна непустая строка`);
  if (!Number.isInteger(raw.number)) add(`${file}: поле «number» — нужно целое число`);
  if (!Number.isInteger(raw.version)) add(`${file}: поле «version» — нужно целое число`);
  if (typeof raw.reviewed !== 'boolean') add(`${file}: поле «reviewed» — нужно true/false`);
  if (!Array.isArray(raw.teile) || raw.teile.length !== 4) {
    add(`${file}: поле «teile» — нужно ровно 4 части`);
    return errs;
  }
  raw.teile.forEach((t: unknown, ti: number) => {
    const w = `${file}, Teil ${ti + 1}`;
    if (!isObj(t)) {
      add(`${w}: не объект`);
      return;
    }
    if (t.teil !== ti + 1) add(`${w}: поле «teil» должно быть ${ti + 1}`);
    if (!isStr(t.title) || !isStr(t.aufgabe)) add(`${w}: нужны строки «title» и «aufgabe»`);
    if (!Array.isArray(t.tracks) || !Array.isArray(t.items)) {
      add(`${w}: нужны «tracks» и «items»`);
      return;
    }
    t.tracks.forEach((tr: unknown, i: number) => {
      const x = `${w}, трек ${i + 1}`;
      if (!isObj(tr)) {
        add(`${x}: не объект`);
        return;
      }
      if (!isStr(tr.id) || !isStr(tr.title)) add(`${x}: нужны строки «id» и «title»`);
      if (!isObj(tr.speakers)) add(`${x}: «speakers» — объект`);
      if (!Array.isArray(tr.lines) || tr.lines.length === 0) add(`${x}: нет транскрипта («lines»)`);
      if (typeof tr.transcriptReviewed !== 'boolean' || typeof tr.audioReviewed !== 'boolean')
        add(`${x}: «transcriptReviewed» и «audioReviewed» — true/false`);
    });
    t.items.forEach((it: unknown, i: number) => {
      const x = `${w}, задание ${i + 1}`;
      if (!isObj(it)) {
        add(`${x}: не объект`);
        return;
      }
      if (!isStr(it.id) || !isStr(it.track) || !isStr(it.text) || !isStr(it.correct))
        add(`${x}: нужны строки «id», «track», «text», «correct»`);
      if (!['mc3', 'richtigFalsch', 'zuordnung'].includes(it.type as string))
        add(`${x}: «type» неверный`);
      if (
        !isObj(it.explanation) ||
        !Object.entries(it.explanation).every(([l, v]) => LANGS.includes(l) && isStr(v))
      )
        add(`${x}: «explanation» — объект {язык: текст}`);
      if (!Array.isArray(it.explanationReviewed)) add(`${x}: «explanationReviewed» — список`);
    });
  });
  return errs;
}

/** Content rules; `audioFiles` = base names (without .mp3) found in public/audio/hoeren, if known. */
export function checkHoeren(set: HoerenSet, audioFiles?: string[]): Issue[] {
  const out: Issue[] = [];
  const err = (message: string) => out.push({ level: 'error', message });
  const warn = (message: string) => out.push({ level: 'warning', message });
  const L = `Hören #${set.number}`;
  const ids = new Set<string>();
  const trackIds = new Set<string>();

  set.teile.forEach((t, ti) => {
    const w = `${L}, Teil ${t.teil}`;
    if (t.tracks.length !== HOEREN_TRACKS[ti])
      err(`${w}: треков ${t.tracks.length}, нужно ${HOEREN_TRACKS[ti]}`);
    if (t.items.length !== HOEREN_ITEMS[ti])
      err(`${w}: заданий ${t.items.length}, нужно ${HOEREN_ITEMS[ti]}`);
    const tids = t.tracks.map((x) => x.id);
    const stmt = (t.statements ?? []).map((s) => s.id);
    if (t.teil === 4 && stmt.length !== 6) err(`${w}: нужно 6 высказываний a–f`);

    for (const tr of t.tracks) {
      const x = `${w}, трек «${tr.id}»`;
      if (trackIds.has(tr.id)) err(`${x}: повтор id трека`);
      trackIds.add(tr.id);
      if (tr.lines.length === 0) err(`${x}: нет транскрипта`);
      for (const [k, s] of Object.entries(tr.speakers))
        if (!VOICES.includes(s.voice))
          err(`${x}: у говорящего ${k} неизвестный голос «${s.voice}»`);
      if (tr.genre && !GENRES.includes(tr.genre)) err(`${x}: неизвестный жанр «${tr.genre}»`);
      for (const l of tr.lines) {
        if (!tr.speakers[l.who]) err(`${x}: реплика от неизвестного говорящего «${l.who}»`);
        if (!l.text.trim()) err(`${x}: пустая реплика`);
      }
      const voices = new Set(Object.values(tr.speakers).map((s) => s.voice));
      if ((t.teil === 3 || t.teil === 4) && voices.size < 2)
        warn(`${x}: в разговоре или мнениях все говорящие одним голосом`);
      if (!tr.transcriptReviewed) warn(`${x}: transcriptReviewed: false`);
      if (!tr.audioReviewed) warn(`${x}: audioReviewed: false (аудио не прослушано человеком)`);
      if (audioFiles && !audioFiles.includes(tr.id)) warn(`${x}: аудиофайла ${tr.id}.mp3 ещё нет`);
    }
    t.items.forEach((it, ii) => {
      const x = `${w}, задание ${ii + 1}`;
      if (ids.has(it.id)) err(`${x}: повтор id «${it.id}»`);
      ids.add(it.id);
      if (!tids.includes(it.track)) err(`${x}: «track» не указывает на трек этой части`);
      if (it.type === 'mc3') {
        if (it.options?.length !== 3 || it.options.some((o) => !o.trim()))
          err(`${x}: нужно 3 непустых варианта`);
        else if (new Set(it.options).size !== 3) err(`${x}: варианты повторяются`);
        if (!['a', 'b', 'c'].includes(it.correct))
          err(`${x}: correct = «${it.correct}», нужно a, b или c`);
      } else if (it.type === 'richtigFalsch') {
        if (!['richtig', 'falsch'].includes(it.correct)) err(`${x}: correct — richtig или falsch`);
      } else if (it.type === 'zuordnung' && !stmt.includes(it.correct))
        err(`${x}: correct = «${it.correct}» — нет такого высказывания`);
      const expected = ['mc3', 'mc3', undefined, 'zuordnung'][ti];
      if (expected && it.type !== expected)
        err(`${x}: тип «${it.type}», в этой части нужен «${expected}»`);
      if (!Object.values(it.explanation).some((v) => v?.trim())) err(`${x}: нет объяснения`);
      else {
        if (!it.explanation.de) warn(`${x}: нет объяснения на немецком`);
        if (!it.explanation.ru) warn(`${x}: нет объяснения на русском`);
      }
    });
    if (t.teil === 3) {
      for (const id of tids) {
        const mine = t.items.filter((i) => i.track === id);
        if (mine.length !== 2 || mine[0]?.type !== 'richtigFalsch' || mine[1]?.type !== 'mc3')
          err(`${w}, трек «${id}»: нужно два задания — richtig/falsch и a/b/c`);
      }
    }
    if (t.teil === 4) {
      const used = new Set(t.items.map((i) => i.correct));
      if (used.size !== t.items.length) err(`${w}: одно высказывание назначено двум людям`);
    }
  });
  if (!set.reviewed) warn(`${L}: reviewed: false (немецкий не проверен человеком)`);
  if (audioFiles)
    for (const f of audioFiles)
      if (!trackIds.has(f)) err(`${L}: аудио «${f}.mp3» без транскрипта (нет трека с таким id)`);
  return out;
}
