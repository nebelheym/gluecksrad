import { describe, expect, it } from 'vitest';
import { buildShareLink, parseShare } from './share';
import { makeClass } from './storage';

const cls = () => {
  const c = makeClass('dev', 'Kurs Ä', ['Mia', 'Omar', 'Zoë']);
  const st = c.students[1];
  if (st) st.present = false;
  return c;
};

describe('share link', () => {
  it('round-trips names, umlauts and attendance', async () => {
    const link = await buildShareLink(cls(), 'https://x/next/');
    expect(link.startsWith('https://x/next/#c=')).toBe(true);
    const back = await parseShare(link.slice(link.indexOf('#')), 'dev2');
    expect(back.name).toBe('Kurs Ä');
    expect(back.students.map((s) => [s.name, s.present])).toEqual([
      ['Mia', true],
      ['Omar', false],
      ['Zoë', true],
    ]);
  });
  it('encrypted link needs the right password', async () => {
    const link = await buildShareLink(cls(), 'https://x/', 'geheim');
    const hash = link.slice(link.indexOf('#'));
    expect(hash.startsWith('#e=')).toBe(true);
    expect((await parseShare(hash, 'd', 'geheim')).students).toHaveLength(3);
    await expect(parseShare(hash, 'd', 'falsch')).rejects.toThrow();
  });
  it('rejects garbage', async () => {
    await expect(parseShare('#c=@@@', 'd')).rejects.toThrow();
  });
});
