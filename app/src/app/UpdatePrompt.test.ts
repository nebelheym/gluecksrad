import { describe, expect, it } from 'vitest';
import { isExamRoute } from './UpdatePrompt';

describe('PWA-02 update banner', () => {
  it('is hidden on exam routes only', () => {
    expect(isExamRoute('/lesen/a/pruefung')).toBe(true);
    expect(isExamRoute('/hoeren/a/pruefung')).toBe(true);
    expect(isExamRoute('/lesen/a/ueben')).toBe(false);
  });
});
