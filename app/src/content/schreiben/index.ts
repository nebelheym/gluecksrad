import aufgabenRaw from './aufgaben.json';
import redemittelRaw from './redemittel.json';

/** SCH-01: a DTZ Schreiben task. Learning content is German and is never translated. */
export type Register = 'halbformell' | 'formell' | 'informell';
export interface SchreibenAufgabe {
  id: string;
  title: string;
  register: Register;
  recipient: string;
  situation: string;
  leitpunkte: string[];
  topic: string;
  source: string;
  reviewed: boolean;
}
export type RedemittelGroup = 'anrede' | 'einleitung' | 'bitte' | 'entschuldigung' | 'schluss';
export type Redemittel = Record<Register, Record<RedemittelGroup, string[]>> & {
  reviewed: boolean;
};

export const aufgaben = aufgabenRaw as SchreibenAufgabe[];
export const redemittel = redemittelRaw as Redemittel;

/** SCH-01.5: problems in the task set (empty = valid). Run in tests, so CI fails on a broken set. */
export function validateAufgaben(list: SchreibenAufgabe[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const a of list) {
    if (ids.has(a.id)) errors.push(`${a.id}: duplicate id`);
    ids.add(a.id);
    if (a.leitpunkte?.length !== 4) errors.push(`${a.id}: needs exactly 4 Leitpunkte`);
    if (!['halbformell', 'formell', 'informell'].includes(a.register))
      errors.push(`${a.id}: bad register`);
    for (const k of ['title', 'recipient', 'situation', 'topic', 'source'] as const)
      if (!a[k]?.trim()) errors.push(`${a.id}: empty ${k}`);
    if (a.situation.length > 400) errors.push(`${a.id}: situation longer than 400 chars`);
    if (typeof a.reviewed !== 'boolean') errors.push(`${a.id}: reviewed missing`);
  }
  return errors;
}

/** Fixed German task wording (learning content, not translated). */
export const TASK_TEXT = {
  points: 'Schreiben Sie etwas zu folgenden Punkten:',
  reminder: 'Vergessen Sie nicht die Anrede und den Gruß am Schluss.',
  groups: {
    anrede: 'Anrede',
    einleitung: 'Einleitung',
    bitte: 'Bitte',
    entschuldigung: 'Entschuldigung / Absage',
    schluss: 'Schluss',
  } satisfies Record<RedemittelGroup, string>,
};
