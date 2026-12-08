import { describe, expect, it } from 'vitest';
import { buildShareLink, MAX_HASH_CHARS, MAX_UNPACKED_BYTES, parseShare } from './share';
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

  it('pentest 07.12: a link that is too long is refused before anything is decoded', async () => {
    const hash = `#c=${'A'.repeat(MAX_HASH_CHARS)}`;
    await expect(parseShare(hash, 'dev')).rejects.toThrow('too large');
  });

  it('pentest 07.12: a "zip bomb" (tiny link, huge unpacked) is cut off, not unpacked', async () => {
    // 20 MB of zeros packs to a few KB
    const huge = new Uint8Array(20_000_000);
    const w = new CompressionStream('deflate-raw');
    const writer = w.writable.getWriter();
    void writer.write(huge);
    void writer.close();
    const packed = new Uint8Array(await new Response(w.readable).arrayBuffer());
    expect(packed.length).toBeLessThan(MAX_HASH_CHARS);
    expect(huge.length).toBeGreaterThan(MAX_UNPACKED_BYTES);
    let s = '';
    for (const b of packed) s += String.fromCharCode(b);
    const hash = `#c=${btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
    const t0 = Date.now();
    await expect(parseShare(hash, 'dev')).rejects.toThrow('too large');
    expect(Date.now() - t0).toBeLessThan(3000);
  });
});
