import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { openDb } from '../questions/db';
import { acceptable, addUserPhotos, clearUserPhotos, loadUserPhotos, topicOf } from './userPhotos';

const f = (name: string, rel?: string, type = 'image/png') => {
  const file = new File([new Uint8Array([1, 2, 3])], name, { type });
  if (rel) Object.defineProperty(file, 'webkitRelativePath', { value: rel });
  return file;
};

describe('own pictures (Teil 2)', () => {
  it('topic: subfolder, folder root, or fallback', () => {
    expect(topicOf(f('a.png', 'Root/Markt/a.png'), '–')).toBe('Markt');
    expect(topicOf(f('a.png', 'Markt/a.png'), '–')).toBe('Markt');
    expect(topicOf(f('a.png'), 'Eigene Bilder')).toBe('Eigene Bilder');
  });
  it('only images up to 20 MB are accepted', () => {
    expect(acceptable(f('a.txt', undefined, 'text/plain'))).toBe(false);
    expect(acceptable({ name: 'big.png', type: 'image/png', size: 21 * 1024 * 1024 })).toBe(false);
    expect(acceptable(f('a.png'))).toBe(true);
  });
  it('stores per topic, reloads, and clears', async () => {
    const db = openDb('own-1');
    const r = await addUserPhotos(
      [
        f('1.png', 'R/Markt/1.png'),
        f('2.png', 'R/Markt/2.png'),
        f('3.png', 'R/Park/3.png'),
        f('x.txt', undefined, 'text/plain'),
      ],
      'Eigene Bilder',
      db,
    );
    expect(r).toEqual({ added: 3, topics: 2, skipped: 1 });
    const by = await loadUserPhotos(db);
    expect(Object.keys(by).sort()).toEqual(['Markt', 'Park']);
    expect(by.Markt).toHaveLength(2);
    await clearUserPhotos(db);
    expect(await loadUserPhotos(db)).toEqual({});
  });
});
