import { useSyncExternalStore } from 'react';
import { prefs } from './prefs';

const listeners = new Set<() => void>();
let current = prefs.getGloss();

export function setGloss(on: boolean) {
  current = on;
  prefs.setGloss(on);
  for (const l of listeners) l();
}

/** "Tap a word to translate" switch; remembered on the device. */
export function useGloss(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}
