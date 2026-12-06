import { describe, expect, it } from 'vitest';
import { exportClasses, parseBackup } from './backup';
import { makeClass } from './storage';

describe('class backup', () => {
  it('round-trips with new ids and keeps names and attendance', () => {
    const c = makeClass('dev', 'Kurs A', ['Mia', 'Omar']);
    const st = c.students[1];
    if (st) st.present = false;
    c.wheelExcl = [c.students[0]?.id ?? ''];
    const back = parseBackup(exportClasses([c]), 'dev2');
    expect(back).toHaveLength(1);
    const b = back[0];
    expect(b?.id).not.toBe(c.id);
    expect(b?.students.map((s) => [s.name, s.present])).toEqual([
      ['Mia', true],
      ['Omar', false],
    ]);
    expect(b?.wheelExcl).toEqual([b?.students[0]?.id]);
    expect(b?.deviceId).toBe('dev2');
  });
  it('reads a backup of the old site', () => {
    const old = JSON.stringify({
      app: 'gluecksrad',
      v: 5,
      classes: [{ id: 'x', name: 'Alt', students: [{ id: 's1', name: 'Eva', present: true }] }],
    });
    expect(parseBackup(old, 'd')[0]?.name).toBe('Alt');
  });
  it('rejects other files and respects the class limit', () => {
    expect(() => parseBackup('{"a":1}', 'd')).toThrow();
    expect(() => parseBackup('nope', 'd')).toThrow();
    const two = exportClasses([makeClass('d', 'A', ['x']), makeClass('d', 'B', ['y'])]);
    expect(parseBackup(two, 'd', 1)).toHaveLength(1);
  });
});
