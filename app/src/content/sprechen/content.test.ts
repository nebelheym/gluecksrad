import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sprechen } from './index';
import type { PhotoManifest } from './types';
import { validateContent } from './validate';

const manifest: PhotoManifest = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../../../images/manifest.json'), 'utf8'),
);

describe('Sprechen content (SPK-06)', () => {
  it('is valid', () => expect(validateContent(sprechen, manifest)).toEqual([]));
  it('has the starter set: 15 Zusatzfragen, 18 themes, 15 situations', () => {
    expect(sprechen.teil1.zusatzfragen).toHaveLength(15);
    expect(sprechen.teil2.themen).toHaveLength(18);
    expect(sprechen.teil3.situationen).toHaveLength(15);
  });
  it('covers every photo set of the old site', () => {
    const covered = new Set(sprechen.teil2.themen.map((t) => t.photoSet));
    expect([...Object.keys(manifest)].filter((k) => !covered.has(k))).toEqual([]);
  });
  it('detects problems', () => {
    const broken = structuredClone(sprechen);
    const first = broken.teil2.themen[0];
    if (first) first.photoSet = 'nope';
    const q = broken.teil1.zusatzfragen[0];
    if (q) q.leitpunkt = 'x';
    expect(validateContent(broken, manifest).length).toBeGreaterThanOrEqual(2);
  });
});
