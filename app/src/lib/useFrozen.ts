import { useState } from 'react';

/**
 * The list drawn on the wheel is kept after a spin so the wheel does not jump; it is dropped as soon
 * as anything else changes the current list. `keyOf` must give equal keys for equal lists.
 */
export function useFrozen<T>(current: T[], keyOf: (list: T[]) => string) {
  const [frozen, setFrozen] = useState<{ list: T[]; key: string } | null>(null);
  const shown = frozen && frozen.key === keyOf(current) ? frozen.list : current;
  return {
    shown,
    /** keep showing `list` until the current list's key stops being `keyAfter` */
    freeze: (list: T[], keyAfter: string) => setFrozen({ list, key: keyAfter }),
    clear: () => setFrozen(null),
  };
}
