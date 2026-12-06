import i18next from 'i18next';
import { create } from 'zustand';
import type { Part, TimerConfig } from '../lib/timer';
import { newId } from './ids';
import { loadState, makeClass, reimportLegacy, saveState } from './storage';
import type { ClassRecord, StartklarState } from './types';

const DEMO_NAMES = ['Anna', 'Ben', 'Clara', 'David', 'Elena', 'Felix', 'Greta', 'Ivan'];
export const MAX_STUDENTS = 100;
export const MAX_CLASSES = 30;
export const NAME_MAX = 40;

interface Actions {
  activeClass: () => ClassRecord;
  setActiveClass: (id: string) => void;
  addClass: (name: string) => void;
  renameClass: (name: string) => void;
  deleteActiveClass: () => void;
  addStudent: (name: string) => boolean;
  removeStudent: (id: string) => void;
  renameStudent: (id: string, name: string) => boolean;
  /** adds several names at once (pasted list); duplicates and empty lines are skipped */
  addNames: (names: string[]) => { added: number; hitLimit: boolean };
  setPresent: (id: string, present: boolean) => void;
  setAllPresent: (present: boolean) => void;
  /** a winner was drawn: remember the name, and take it out of the wheel when exclusion is on */
  recordWinner: (id: string) => void;
  markCalled: (id: string, called: boolean) => void;
  resetRound: () => void;
  clearHistory: () => void;
  setExcludeWheel: (v: boolean) => void;
  setSound: (v: boolean) => void;
  setFullMotion: (v: boolean) => void;
  setTextTopics: (list: string[]) => void;
  markSpoken: (ids: string[]) => void;
  resetSpoken: () => void;
  setNoRepeat: (v: boolean) => void;
  setTimer: (part: Part, cfg: TimerConfig) => void;
  reimport: () => boolean;
  /** adds classes from a backup or a share link; returns how many were added */
  addClasses: (classes: ClassRecord[]) => number;
}

export type Store = StartklarState & Actions;

const t = (k: 'class.demoName' | 'class.defaultName') => i18next.t(k);

export const useStore = create<Store>((set, get) => {
  const initial = loadState(localStorage, {
    demoClass: t('class.demoName'),
    defaultClass: t('class.defaultName'),
    demoNames: DEMO_NAMES,
  });

  /** Applies a change to the active class. */
  const patchClass = (fn: (c: ClassRecord) => ClassRecord) =>
    set((s) => ({ classes: s.classes.map((c) => (c.id === s.activeClassId ? fn(c) : c)) }));

  return {
    ...initial,
    activeClass: () => {
      const s = get();
      return s.classes.find((c) => c.id === s.activeClassId) ?? (s.classes[0] as ClassRecord);
    },
    setActiveClass: (id) => set({ activeClassId: id }),
    addClass: (name) => {
      const s = get();
      if (s.classes.length >= MAX_CLASSES) return;
      const c = makeClass(s.deviceId, name.trim().slice(0, NAME_MAX) || t('class.defaultName'));
      set({ classes: [...s.classes, c], activeClassId: c.id });
    },
    renameClass: (name) => {
      const clean = name.trim().slice(0, NAME_MAX);
      if (clean) patchClass((c) => ({ ...c, name: clean }));
    },
    deleteActiveClass: () => {
      const s = get();
      if (s.classes.length <= 1) return;
      const rest = s.classes.filter((c) => c.id !== s.activeClassId);
      set({ classes: rest, activeClassId: (rest[0] as ClassRecord).id });
    },
    addStudent: (name) => {
      const clean = name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
      const c = get().activeClass();
      if (!clean || c.students.length >= MAX_STUDENTS) return false;
      if (c.students.some((x) => x.name.toLowerCase() === clean.toLowerCase())) return false;
      patchClass((cl) => ({
        ...cl,
        students: [...cl.students, { id: newId(), name: clean, present: true }],
      }));
      return true;
    },
    renameStudent: (id, name) => {
      const clean = name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
      const c = get().activeClass();
      if (!clean) return false;
      if (c.students.some((x) => x.id !== id && x.name.toLowerCase() === clean.toLowerCase()))
        return false;
      patchClass((cl) => ({
        ...cl,
        students: cl.students.map((x) => (x.id === id ? { ...x, name: clean } : x)),
      }));
      return true;
    },
    addNames: (names) => {
      let added = 0;
      let hitLimit = false;
      patchClass((cl) => {
        const students = [...cl.students];
        const seen = new Set(students.map((x) => x.name.toLowerCase()));
        for (const raw of names) {
          const clean = raw.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
          if (!clean || seen.has(clean.toLowerCase())) continue;
          if (students.length >= MAX_STUDENTS) {
            hitLimit = true;
            break;
          }
          seen.add(clean.toLowerCase());
          students.push({ id: newId(), name: clean, present: true });
          added++;
        }
        return { ...cl, students };
      });
      return { added, hitLimit };
    },
    removeStudent: (id) =>
      patchClass((c) => ({
        ...c,
        students: c.students.filter((x) => x.id !== id),
        wheelExcl: c.wheelExcl.filter((x) => x !== id),
        spoken: c.spoken.filter((x) => x !== id),
      })),
    setPresent: (id, present) =>
      patchClass((c) => ({
        ...c,
        students: c.students.map((x) => (x.id === id ? { ...x, present } : x)),
      })),
    setAllPresent: (present) =>
      patchClass((c) => ({ ...c, students: c.students.map((x) => ({ ...x, present })) })),
    recordWinner: (id) => {
      const exclude = get().settings.excludeWheel;
      patchClass((c) => {
        const name = c.students.find((x) => x.id === id)?.name;
        return {
          ...c,
          history: name ? [...c.history, name].slice(-200) : c.history,
          wheelExcl: exclude && !c.wheelExcl.includes(id) ? [...c.wheelExcl, id] : c.wheelExcl,
        };
      });
    },
    markCalled: (id, called) =>
      patchClass((c) => ({
        ...c,
        wheelExcl: called
          ? c.wheelExcl.includes(id)
            ? c.wheelExcl
            : [...c.wheelExcl, id]
          : c.wheelExcl.filter((x) => x !== id),
      })),
    resetRound: () => patchClass((c) => ({ ...c, wheelExcl: [] })),
    clearHistory: () => patchClass((c) => ({ ...c, history: [] })),
    setExcludeWheel: (v) => set((s) => ({ settings: { ...s.settings, excludeWheel: v } })),
    setSound: (v) => set((s) => ({ settings: { ...s.settings, sound: v } })),
    markSpoken: (ids) => patchClass((c) => ({ ...c, spoken: [...new Set([...c.spoken, ...ids])] })),
    resetSpoken: () => patchClass((c) => ({ ...c, spoken: [] })),
    setFullMotion: (v) => set((s) => ({ settings: { ...s.settings, fullMotion: v } })),
    setTextTopics: (list) =>
      set((s) => ({
        settings: {
          ...s.settings,
          textTopics: list
            .map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 100))
            .filter(Boolean)
            .slice(0, 300),
        },
      })),
    setNoRepeat: (v) => set((s) => ({ settings: { ...s.settings, noRepeat: v } })),
    setTimer: (part, cfg) =>
      set((s) => ({ settings: { ...s.settings, timers: { ...s.settings.timers, [part]: cfg } } })),
    addClasses: (classes) => {
      const s = get();
      const take = classes.slice(0, Math.max(0, MAX_CLASSES - s.classes.length));
      const first = take[0];
      if (!first) return 0;
      set({ classes: [...s.classes, ...take], activeClassId: first.id });
      return take.length;
    },
    reimport: () => {
      const next = reimportLegacy(localStorage, get(), t('class.defaultName'));
      if (!next) return false;
      set(next);
      return true;
    },
  };
});

function snapshot(s: Store): StartklarState {
  return {
    v: 1,
    deviceId: s.deviceId,
    activeClassId: s.activeClassId,
    classes: s.classes,
    settings: s.settings,
  };
}

// Persist every change (and the first state, so the device id exists from the first start).
saveState(localStorage, snapshot(useStore.getState()));
useStore.subscribe((s) => saveState(localStorage, snapshot(s)));
