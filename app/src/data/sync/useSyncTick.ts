import { useEffect, useState } from 'react';

/** Grows when a sync round brought answers from another device: use it as an effect dependency to reload. */
export function useSyncTick(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const on = () => setN((x) => x + 1);
    window.addEventListener('startklar-sync', on);
    return () => window.removeEventListener('startklar-sync', on);
  }, []);
  return n;
}
