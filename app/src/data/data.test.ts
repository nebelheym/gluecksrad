import { beforeEach, describe, expect, it } from 'vitest';
import { newId } from './ids';
import { readLegacy } from './legacy';
import { loadState, reimportLegacy, STATE_KEY, saveState } from './storage';

/** localStorage double that records every write, so we can prove the old keys are never written. */
class FakeStorage implements Storage {
  data = new Map<string, string>();
  writes: string[] = [];
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.writes.push(`remove:${k}`);
    this.data.delete(k);
  }
  setItem(k: string, v: string) {
    this.writes.push(`set:${k}`);
    this.data.set(k, v);
  }
}

const names = { demoClass: 'Demo', defaultClass: 'Meine Klasse', demoNames: ['Anna', 'Ben'] };
const OLD = {
  v: 5,
  sound: false,
  excludeWheel: false,
  activeId: 'id_c2',
  classes: [
    {
      id: 'id_c1',
      name: 'A2',
      students: [{ id: 'id_s1', name: 'Mia', present: true }],
      history: ['Mia'],
      wheelExcl: ['id_s1'],
    },
    {
      id: 'id_c2',
      name: 'B1',
      students: [{ id: 'id_s2', name: 'Lena', present: false }],
      history: [],
      wheelExcl: ['nope'],
    },
  ],
};

let st: FakeStorage;
beforeEach(() => {
  st = new FakeStorage();
});

describe('legacy import (gluecksrad_v5)', () => {
  it('reads classes, keeps ids and never writes or removes gluecksrad_* keys', () => {
    st.data.set('gluecksrad_v5', JSON.stringify(OLD));
    const before = st.getItem('gluecksrad_v5');
    const state = loadState(st, names);
    saveState(st, state);
    reimportLegacy(st, state, names.defaultClass);
    expect(state.classes.map((c) => c.id)).toEqual(['id_c1', 'id_c2']);
    expect(state.activeClassId).toBe('id_c2');
    expect(state.classes[0]?.students[0]?.id).toBe('id_s1');
    expect(state.classes[1]?.wheelExcl).toEqual([]); // dangling id dropped
    expect(state.settings).toMatchObject({ excludeWheel: false, sound: false });
    expect(st.writes.filter((w) => w.includes('gluecksrad_'))).toEqual([]);
    expect(st.getItem('gluecksrad_v5')).toBe(before);
    expect(st.writes).toEqual([`set:${STATE_KEY}`]);
  });

  it('survives corrupt data', () => {
    st.data.set('gluecksrad_v5', '{not json');
    expect(readLegacy(st, 'd', 'x')).toBeNull();
    expect(loadState(st, names).classes[0]?.name).toBe('Demo');
  });

  it('imports the old single-class v4 format with a default name', () => {
    st.data.set('gluecksrad_students_de_v4', JSON.stringify([{ id: 'id_a', name: 'Ola' }]));
    const state = loadState(st, names);
    expect(state.classes[0]?.name).toBe('Meine Klasse');
    expect(state.classes[0]?.students[0]?.name).toBe('Ola');
  });
});

describe('startklar_v1', () => {
  it('gives every class an id, createdAt and the deviceId', () => {
    const state = loadState(st, names);
    for (const c of state.classes) {
      expect(c.id).toBeTruthy();
      expect(Number.isNaN(Date.parse(c.createdAt))).toBe(false);
      expect(c.deviceId).toBe(state.deviceId);
    }
  });

  it('keeps the deviceId across reloads', () => {
    const first = loadState(st, names);
    saveState(st, first);
    const second = loadState(st, names);
    expect(second.deviceId).toBe(first.deviceId);
    expect(second.classes[0]?.id).toBe(first.classes[0]?.id);
  });

  it('generates unique UUIDs', () => {
    expect(newId()).toMatch(/^[0-9a-f-]{36}$/);
    expect(newId()).not.toBe(newId());
  });
});
