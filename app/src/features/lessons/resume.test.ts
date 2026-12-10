import { beforeEach, describe, expect, it } from 'vitest';
import { clearResume, loadResume, saveResume, setRunKey } from './resume.ts';

const mem = (): Storage => {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
};

describe('LSN-08 resume point', () => {
  let s: Storage;
  beforeEach(() => {
    s = mem();
  });

  it('LSN-08.1 restores idx and score of an unfinished run', () => {
    saveResume(setRunKey('a', 1), { idx: 22, score: 20, n: 40 }, s);
    expect(loadResume(setRunKey('a', 1), 40, s)).toEqual({ idx: 22, score: 20, n: 40 });
  });

  it('LSN-08.2 a finished run leaves no point', () => {
    saveResume('k', { idx: 5, score: 3, n: 10 }, s);
    saveResume('k', { idx: 10, score: 8, n: 10 }, s);
    expect(loadResume('k', 10, s)).toBeNull();
  });

  it('LSN-08.3 a point for a run of another length is ignored', () => {
    saveResume('k', { idx: 5, score: 3, n: 10 }, s);
    expect(loadResume('k', 12, s)).toBeNull();
  });

  it('LSN-08.4 start over clears; broken storage is harmless', () => {
    saveResume('k', { idx: 5, score: 3, n: 10 }, s);
    clearResume('k', s);
    expect(loadResume('k', 10, s)).toBeNull();
    s.setItem('startklar_resume', '{not json');
    expect(loadResume('k', 10, s)).toBeNull();
  });
});
