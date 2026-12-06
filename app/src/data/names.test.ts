import { describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
  key: (i: number) => [...mem.keys()][i] ?? null,
  get length() {
    return mem.size;
  },
});
const { useStore } = await import('./store');

describe('class list editing', () => {
  it('addNames skips duplicates and blanks, renameStudent keeps ids and rejects duplicates', () => {
    const s = useStore.getState();
    const before = s.activeClass().students.length;
    const r = s.addNames(['Zed', ' zed ', '', 'Yara\n'.trim()]);
    expect(r).toEqual({ added: 2, hitLimit: false });
    const c = useStore.getState().activeClass();
    expect(c.students).toHaveLength(before + 2);
    const zed = c.students.find((x) => x.name === 'Zed');
    expect(zed).toBeTruthy();
    expect(useStore.getState().renameStudent(zed?.id ?? '', 'Yara')).toBe(false);
    expect(useStore.getState().renameStudent(zed?.id ?? '', 'Zeta')).toBe(true);
    expect(
      useStore
        .getState()
        .activeClass()
        .students.find((x) => x.id === zed?.id)?.name,
    ).toBe('Zeta');
  });
});

describe('legacy topic list', () => {
  it('only a changed list counts as custom', async () => {
    const { customTopics } = await import('./storage');
    const { default: def } = await import('../content/sprechen/textthemen.json');
    expect(customTopics(undefined)).toBeUndefined();
    expect(customTopics([...def.themen])).toBeUndefined();
    expect(customTopics(['Mein Thema'])).toEqual(['Mein Thema']);
  });
});
