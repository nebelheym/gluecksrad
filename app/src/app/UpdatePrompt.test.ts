import { describe, expect, it } from 'vitest';
import { isExamRoute, shouldShowUpdate } from './UpdatePrompt';

describe('PWA-02 update banner', () => {
  it('is hidden on exam routes only', () => {
    expect(isExamRoute('/lesen/a/pruefung')).toBe(true);
    expect(isExamRoute('/hoeren/a/pruefung')).toBe(true);
    expect(isExamRoute('/lesen/a/ueben')).toBe(false);
  });

  it('is hidden in projector mode and while a timer runs', () => {
    expect(shouldShowUpdate(true, '/', {})).toBe(true);
    expect(shouldShowUpdate(false, '/', {})).toBe(false);
    expect(shouldShowUpdate(true, '/', { scale: 'projector' })).toBe(false);
    expect(shouldShowUpdate(true, '/', { timer: 'on' })).toBe(false);
  });
});
