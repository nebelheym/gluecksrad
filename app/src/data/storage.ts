import textThemen from '../content/sprechen/textthemen.json';
import { ensureDeviceId, newId, nowIso } from './ids';
import { readLegacy } from './legacy';
import type { ClassRecord, Settings, StartklarState } from './types';

export const STATE_KEY = 'startklar_v1';

export const DEFAULT_SETTINGS: Settings = {
  excludeWheel: true,
  sound: true,
  timers: {},
  noRepeat: true,
};

/** Topic list of the old site, only when the teacher changed it (the default list is built in). */
export function customTopics(list: string[] | undefined): string[] | undefined {
  if (!list?.length) return undefined;
  const same =
    list.length === textThemen.themen.length && list.every((x, i) => x === textThemen.themen[i]);
  return same ? undefined : list;
}

export function makeClass(deviceId: string, name: string, names: string[] = []): ClassRecord {
  return {
    id: newId(),
    createdAt: nowIso(),
    deviceId,
    name,
    students: names.map((n) => ({ id: newId(), name: n, present: true })),
    history: [],
    wheelExcl: [],
    spoken: [],
  };
}

function isState(v: unknown): v is StartklarState {
  const s = v as Partial<StartklarState> | null;
  return !!s && s.v === 1 && Array.isArray(s.classes) && s.classes.length > 0;
}

/** Fills fields added after the first release, so states saved earlier keep working. */
function normalize(s: StartklarState): StartklarState {
  return {
    ...s,
    classes: s.classes.map((c) => ({ ...c, spoken: Array.isArray(c.spoken) ? c.spoken : [] })),
    settings: { ...DEFAULT_SETTINGS, ...s.settings, timers: s.settings?.timers ?? {} },
  };
}

function read(storage: Pick<Storage, 'getItem'>): StartklarState | null {
  try {
    const raw = storage.getItem(STATE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return isState(parsed) ? normalize(parsed) : null;
  } catch {
    return null;
  }
}

export interface Names {
  demoClass: string;
  defaultClass: string;
  demoNames: string[];
}

/** Own state -> import from the old site -> demo class. Writes only `startklar_*` keys. */
export function loadState(storage: Storage, names: Names): StartklarState {
  const own = read(storage);
  if (own) {
    own.deviceId = ensureDeviceId(own);
    return own;
  }
  const deviceId = ensureDeviceId(null);
  const legacy = readLegacy(storage, deviceId, names.defaultClass);
  if (legacy) {
    return {
      v: 1,
      deviceId,
      activeClassId: legacy.activeClassId,
      classes: legacy.classes,
      settings: {
        ...DEFAULT_SETTINGS,
        excludeWheel: legacy.excludeWheel,
        sound: legacy.sound,
        textTopics: customTopics(legacy.picTopics),
      },
    };
  }
  const demo = makeClass(deviceId, names.demoClass, names.demoNames);
  return { v: 1, deviceId, activeClassId: demo.id, classes: [demo], settings: DEFAULT_SETTINGS };
}

export function saveState(storage: Pick<Storage, 'setItem'>, state: StartklarState) {
  try {
    storage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // storage full or blocked: keep working in memory
  }
}

/** "Import again from Glücksrad": replaces only the classes in `startklar_v1`, never touches `gluecksrad_*`. */
export function reimportLegacy(
  storage: Pick<Storage, 'getItem'>,
  state: StartklarState,
  defaultName: string,
): StartklarState | null {
  const legacy = readLegacy(storage, state.deviceId, defaultName);
  if (!legacy) return null;
  return {
    ...state,
    classes: legacy.classes,
    activeClassId: legacy.activeClassId,
    settings: {
      ...state.settings,
      excludeWheel: legacy.excludeWheel,
      sound: legacy.sound,
      textTopics: customTopics(legacy.picTopics) ?? state.settings.textTopics,
    },
  };
}
