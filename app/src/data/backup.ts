import { newId } from './ids';
import { toClass } from './legacy';
import type { ClassRecord } from './types';

const MAX_CLASSES = 30;

/** Backup file of the classes. Settings and the attempt log have their own export (SEC-08). */
export function exportClasses(classes: ClassRecord[]): string {
  return JSON.stringify({ app: 'startklar', v: 1, classes }, null, 2);
}

/**
 * Reads a backup of this app or of the old site (`gluecksrad-backup-*.json`).
 * Every class and student gets a new id, so nothing collides with existing data.
 * Throws when the text is not a backup.
 */
export function parseBackup(text: string, deviceId: string, room = MAX_CLASSES): ClassRecord[] {
  let p: { app?: string; classes?: unknown };
  try {
    p = JSON.parse(text);
  } catch {
    throw new Error('bad');
  }
  if (!p || (p.app !== 'gluecksrad' && p.app !== 'startklar') || !Array.isArray(p.classes))
    throw new Error('bad');
  const out: ClassRecord[] = [];
  for (const raw of p.classes.slice(0, Math.max(0, room))) {
    const c = toClass(raw, deviceId, '–');
    if (!c) continue;
    const map = new Map(c.students.map((s) => [s.id, newId()]));
    out.push({
      ...c,
      id: newId(),
      students: c.students.map((s) => ({ ...s, id: map.get(s.id) as string })),
      wheelExcl: c.wheelExcl.map((x) => map.get(x)).filter((x): x is string => !!x),
      spoken: [],
    });
  }
  if (!out.length) throw new Error('empty');
  return out;
}
