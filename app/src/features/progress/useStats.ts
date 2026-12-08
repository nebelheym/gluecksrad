import { useEffect, useState } from 'react';
import { useSyncTick } from '../../data/sync/useSyncTick';
import { db } from '../questions/db';
import { computeStats, type Stats } from './stats';

/** Streak and XP from the local attempt log; null until loaded (or if IndexedDB is unavailable). */
export function useStats(): Stats | null {
  const [stats, setStats] = useState<Stats | null>(null);
  const tick = useSyncTick();
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload after sync brought answers
  useEffect(() => {
    let alive = true;
    db.attempts
      .toArray()
      .then((a) => alive && setStats(computeStats(a)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [tick]);
  return stats;
}
