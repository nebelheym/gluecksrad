import { newId, nowIso } from './ids';
import type { ClassRecord, Student } from './types';

/**
 * Read-only import of the old site (docs/ARCHITECTURE.md §6.3).
 * It NEVER writes or removes `gluecksrad_*` keys until the switchover (CLAUDE.md).
 */
export const LEGACY_STATE_KEY = 'gluecksrad_v5';
const LEGACY_KEYS = {
  students: ['gluecksrad_students_de_v4', 'gluecksrad_students_de_v3'],
  history: 'gluecksrad_history_de_v4',
  wheelExcl: 'gluecksrad_wheel_excl_v4',
} as const;

const MAX_STUDENTS = 100;
const MAX_CLASSES = 30;
const NAME_MAX = 40;

type ReadOnlyStorage = Pick<Storage, 'getItem'>;

const clean = (s: unknown, max = NAME_MAX): string =>
  typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '';

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function parseJson(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function toStudents(list: unknown): Student[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: Student[] = [];
  for (const s of list) {
    const item = isObject(s) ? s : {};
    const name = clean(item.name);
    if (!name) continue;
    let id = clean(item.id, 60) || newId();
    if (seen.has(id)) id = newId();
    seen.add(id);
    out.push({ id, name, present: item.present !== false });
  }
  return out.slice(0, MAX_STUDENTS);
}

export function toClass(raw: unknown, deviceId: string, fallbackName: string): ClassRecord | null {
  if (!isObject(raw)) return null;
  const students = toStudents(raw.students);
  const ids = new Set(students.map((s) => s.id));
  const strings = (a: unknown, max: number) =>
    Array.isArray(a)
      ? a
          .map((x) => clean(x))
          .filter(Boolean)
          .slice(-max)
      : [];
  return {
    id: clean(raw.id, 60) || newId(),
    createdAt: nowIso(),
    deviceId,
    name: clean(raw.name) || fallbackName,
    students,
    history: strings(raw.history, 200),
    wheelExcl: Array.isArray(raw.wheelExcl)
      ? raw.wheelExcl.filter((x): x is string => typeof x === 'string' && ids.has(x))
      : [],
    spoken: [],
  };
}

export interface LegacyImport {
  classes: ClassRecord[];
  activeClassId: string;
  sound: boolean;
  excludeWheel: boolean;
  /** the teacher's own topic list for the picture description, if it differs from the default */
  picTopics?: string[];
}

/** Returns null when the old site has no usable data. `defaultName` is used for the unnamed v4 class. */
export function readLegacy(
  storage: ReadOnlyStorage,
  deviceId: string,
  defaultName: string,
): LegacyImport | null {
  const v5 = parseJson(storage.getItem(LEGACY_STATE_KEY));
  if (isObject(v5) && Array.isArray(v5.classes)) {
    const classes = v5.classes
      .map((c) => toClass(c, deviceId, '–'))
      .filter((c): c is ClassRecord => c !== null)
      .slice(0, MAX_CLASSES);
    const first = classes[0];
    if (first) {
      const active = classes.find((c) => c.id === v5.activeId) ?? first;
      return {
        classes,
        activeClassId: active.id,
        sound: v5.sound !== false,
        excludeWheel: v5.excludeWheel !== false,
        picTopics: Array.isArray(v5.picTopics)
          ? v5.picTopics
              .map((x) => clean(x, 100))
              .filter(Boolean)
              .slice(0, 300)
          : undefined,
      };
    }
  }
  // Even older single-class format (v4/v3).
  const students = LEGACY_KEYS.students
    .map((k) => parseJson(storage.getItem(k)))
    .find(Array.isArray);
  if (!students?.length) return null;
  const cls = toClass(
    {
      name: '',
      students,
      history: parseJson(storage.getItem(LEGACY_KEYS.history)),
      wheelExcl: parseJson(storage.getItem(LEGACY_KEYS.wheelExcl)),
    },
    deviceId,
    defaultName,
  );
  return cls ? { classes: [cls], activeClassId: cls.id, sound: true, excludeWheel: true } : null;
}
