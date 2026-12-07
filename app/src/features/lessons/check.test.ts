import { describe, expect, it } from 'vitest';
import { checkGaps, checkText, overall } from './check';

describe('LSN-04 checking typed answers', () => {
  it.each([
    [' schnellen ', ['schnellen'], 'right'],
    [
      'Obwohl es regnet gehen wir spazieren',
      ['Obwohl es regnet, gehen wir spazieren.'],
      'spelling',
    ],
    ['grosse', ['große'], 'spelling'],
    ['Strasse', ['Straße'], 'spelling'],
    ['schoenen', ['schönen'], 'spelling'],
    ['bus', ['Bus'], 'spelling'],
    ['schnelle', ['schnellen'], 'wrong'],
    ['„Ja“', ['"Ja"'], 'right'],
    ['Wir fahren mit dem Zug .', ['Wir fahren mit dem Zug.'], 'right'],
    ['Wir  fahren mit dem Zug!', ['Wir fahren mit dem Zug.'], 'right'],
    ['', ['x'], 'wrong'],
  ])('LSN-04: %j against %j → %s', (given, acc, want) => {
    expect(checkText(given, acc)).toBe(want);
  });

  it('LSN-04: any accepted variant counts (Sturms / Sturmes)', () => {
    expect(checkText('es', ['s', 'es'])).toBe('right');
  });

  it('LSN-02: one wrong gap makes the item wrong, the other gap stays right', () => {
    const v = checkGaps(['des', 'dem'], [['des'], ['der']]);
    expect(v).toEqual(['right', 'wrong']);
    expect(overall(v)).toBe('wrong');
    expect(overall(['right', 'spelling'])).toBe('spelling');
  });
});
