import { useSyncExternalStore } from 'react';

const KEY = 'startklar_teacher_mode';
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}
let current = read();

/**
 * Teacher tools (group mode, projector mode) are hidden from students. They appear on a device after
 * the teacher entered a valid teacher code once (#/teacher); this is a convenience, not access control.
 */
export function setTeacherMode(on: boolean) {
  current = on;
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // storage unavailable: unlocked for this visit only
  }
  for (const l of listeners) l();
}

export function useTeacherMode(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}
