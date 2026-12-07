import { useEffect, useState } from 'react';
import { lessons } from '../../content/lessons';
import { questionSets } from '../../content/questions';
import { useSyncTick } from '../../data/sync/useSyncTick';
import type { Attempt } from '../../data/types';
import { db } from '../questions/db';
import { type Achievement, type AchievementId, computeAchievements } from './achievementRules';

export const achievementsOf = (attempts: Attempt[]) =>
  computeAchievements(attempts, lessons, questionSets);

/** The attempt log of this device (reloads after sync); null until loaded. */
export function useAttemptLog(): Attempt[] | null {
  const [log, setLog] = useState<Attempt[] | null>(null);
  const tick = useSyncTick();
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload after sync brought answers
  useEffect(() => {
    let alive = true;
    db.attempts
      .toArray()
      .then((a) => alive && setLog(a))
      .catch(() => alive && setLog([]));
    return () => {
      alive = false;
    };
  }, [tick]);
  return log;
}

/** PRF-03: achievements already done when a test starts. */
export function useDoneAtStart(): Set<AchievementId> | null {
  const [done, setDone] = useState<Set<AchievementId> | null>(null);
  useEffect(() => {
    void db.attempts
      .toArray()
      .then((a) =>
        setDone(
          new Set(
            achievementsOf(a)
              .filter((x) => x.done)
              .map((x) => x.id),
          ),
        ),
      )
      .catch(() => setDone(null));
  }, []);
  return done;
}

export type { Achievement };
