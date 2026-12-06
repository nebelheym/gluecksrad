import { describe, expect, it } from 'vitest';
import type { Question } from '../../content/questions';
import { pickExplanation, splitGerman } from './explain';

const q = (over: Partial<Question> = {}): Question => ({
  id: 'x',
  text: 't',
  answers: ['a', 'b', 'c', 'd'],
  correct: 1,
  timeLimit: 20,
  topic: 't',
  explanation: { de: 'Deutsch', ru: 'Русский', es: 'Español' },
  explanationReviewed: ['ru'],
  reviewed: false,
  ...over,
});

describe('explanation language (QST-05)', () => {
  it('uses the UI language when it exists', () => {
    expect(pickExplanation(q(), 'ru')).toMatchObject({
      lang: 'ru',
      text: 'Русский',
      fallback: false,
      unverified: false,
    });
  });
  it('falls back to German when the UI language has none', () => {
    expect(pickExplanation(q(), 'tr')).toMatchObject({
      lang: 'de',
      fallback: true,
      unverified: false,
    });
  });
  it('marks an unreviewed translation', () => {
    expect(pickExplanation(q(), 'es')).toMatchObject({ lang: 'es', unverified: true });
  });
  it('German itself is not marked', () => {
    expect(pickExplanation(q(), 'de')?.unverified).toBe(false);
  });
  it('returns null without any explanation', () => {
    expect(pickExplanation(q({ explanation: {} }), 'de')).toBeNull();
  });
});

describe('German inside a translation', () => {
  it('marks German runs', () => {
    expect(
      splitGerman('helfen + Dat., вежливо к Frau Klein → Ihnen.')
        .filter((s) => s.german)
        .map((s) => s.text),
    ).toEqual(['helfen', 'Dat.', 'Frau Klein', 'Ihnen.']);
  });
  it('keeps the text intact', () => {
    const t = 'Результат: gehe ich, и dem Bus.';
    expect(
      splitGerman(t)
        .map((s) => s.text)
        .join(''),
    ).toBe(t);
  });
  it('no German, one plain segment', () => {
    expect(splitGerman('только русский')).toEqual([{ text: 'только русский', german: false }]);
  });
});
