import { describe, expect, it } from 'vitest';
import { levels } from '../../levels';
import { getVocab, parseLine, toBuffelCsv, vocabTopicIds } from './index';

describe('vocab lines', () => {
  it('noun with article', () => {
    expect(parseLine('der Bahnhof | Bahnhöfe | вокзал | station')).toMatchObject({
      type: 'word',
      german: 'Bahnhof',
      gender: 'der',
      pos: 'noun',
      plural: 'Bahnhöfe',
      translations: ['вокзал', 'station'],
    });
  });
  it('reflexive verb and phrase', () => {
    expect(parseLine('sich bewerben | | подавать | to apply')).toMatchObject({
      german: 'bewerben',
      reflexive: true,
      pos: 'verb',
    });
    expect(parseLine('~ Guten Tag! | | Добрый день! | Hello!')?.type).toBe('phrase');
    expect(parseLine('letzte Woche | | на прошлой неделе | last week')?.type).toBe('phrase');
  });
  it('csv quotes commas and starts with BOM', () => {
    const e = parseLine('das Land | Länder | страна, государство | country');
    if (!e) throw new Error('no entry');
    const csv = toBuffelCsv([e], 'S', 'T');
    expect(csv.startsWith('﻿type,german,')).toBe(true);
    expect(csv).toContain('"страна, государство | country"');
  });
});

describe('vocab coverage', () => {
  it('every topic of every level has words, and no vocab topic is orphaned', () => {
    for (const l of levels) {
      const ids = l.topics.map((x) => x.id);
      for (const id of ids)
        expect(getVocab(l.id, id).length, `${l.id}/${id}`).toBeGreaterThanOrEqual(10);
      expect(vocabTopicIds(l.id).sort(), l.id).toEqual([...ids].sort());
    }
  });
  it('no duplicate german word inside a topic', () => {
    for (const l of levels)
      for (const t of l.topics) {
        const keys = getVocab(l.id, t.id).map((e) => `${e.gender} ${e.german}`);
        expect(new Set(keys).size, `${l.id}/${t.id}`).toBe(keys.length);
      }
  });
});
