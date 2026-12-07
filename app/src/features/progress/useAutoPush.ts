import { useEffect } from 'react';
import { loadTpr, pushProgress } from '../../data/tpr';
import { db } from '../questions/db';

const MIN_GAP_MS = 60_000;

/** TPR-03.1: while sharing is on, send the aggregates on start and when the app goes to the background. */
export function useAutoPush() {
  useEffect(() => {
    let last = 0;
    const go = () => {
      if (!loadTpr() || Date.now() - last < MIN_GAP_MS) return;
      last = Date.now();
      db.attempts
        .toArray()
        .then(pushProgress)
        .catch(() => {
          // offline or refused: the device log is primary, the next try sends it all
        });
    };
    const onHide = () => document.visibilityState === 'hidden' && go();
    go();
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);
}
