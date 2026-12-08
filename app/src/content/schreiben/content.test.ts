import { describe, expect, it } from 'vitest';
import { aufgaben, type SchreibenAufgabe, validateAufgaben } from '.';

describe('SCH-01 Schreiben tasks', () => {
  it('the bundled set is valid', () => {
    expect(validateAufgaben(aufgaben)).toEqual([]);
    expect(aufgaben.length).toBeGreaterThanOrEqual(8);
  });
  it('a task with 3 Leitpunkte fails the check', () => {
    const bad = { ...aufgaben[0], leitpunkte: ['a', 'b', 'c'] } as SchreibenAufgabe;
    expect(validateAufgaben([bad])).toContain(`${bad.id}: needs exactly 4 Leitpunkte`);
  });
});
