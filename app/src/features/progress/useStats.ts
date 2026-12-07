import { useEffect, useState } from 'react';
import { db } from '../questions/db';
import { computeStats, type Stats } from './stats';

/** Streak and XP from the local attempt log; null until loaded (or if IndexedDB is unavailable). */
export function useStats(): Stats | null {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    let alive = true;
    db.attempts
      .toArray()
      .then((a) => alive && setStats(computeStats(a)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return stats;
}
