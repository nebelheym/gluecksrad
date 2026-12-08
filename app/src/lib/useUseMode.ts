import { useSyncExternalStore } from 'react';
import { prefs, type UseMode } from './prefs';

const listeners = new Set<() => void>();
let current: UseMode = prefs.getUse();

export function setUseMode(m: UseMode) {
  current = m;
  prefs.setUse(m);
  for (const l of listeners) l();
}

/** "Solo / Group" switch in the header; remembered on the device. */
export function useUseMode(): UseMode {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}
