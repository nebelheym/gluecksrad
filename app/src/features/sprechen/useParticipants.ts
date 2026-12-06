import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../data/store';
import type { Student } from '../../data/types';
import { cryptoInt } from '../../lib/random';
import { candidates, formPairs, remainingPairs } from './selection';

export type DrawMode = 'pairs' | 'single';

/**
 * Who is up (SPK-01). Pairs are formed once per round and the wheel draws among the pairs that are
 * still to come; with "no repeats" nobody is drawn twice until everybody has spoken.
 */
export function useParticipants(mode: DrawMode) {
  const cls = useStore((s) => s.activeClass());
  const noRepeat = useStore((s) => s.settings.noRepeat);
  const markSpoken = useStore((s) => s.markSpoken);
  const resetSpoken = useStore((s) => s.resetSpoken);

  const [nonce, setNonce] = useState(0);
  const [trio, setTrio] = useState(false);
  const [drawn, setDrawn] = useState<string[] | null>(null);

  const nameOf = useMemo(() => {
    const m = new Map<string, Student>(cls.students.map((x) => [x.id, x]));
    return (id: string) => m.get(id)?.name ?? '?';
  }, [cls.students]);

  // Pairs are rebuilt when the class, the attendance, the mode or the round changes, not when someone speaks.
  const presentKey = cls.students
    .filter((x) => x.present)
    .map((x) => x.id)
    .sort()
    .join(',');
  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuild only on these keys
  const round = useMemo(() => {
    const pool = candidates(cls.students, cls.spoken, noRepeat);
    return mode === 'pairs' ? formPairs(pool, cryptoInt) : { pairs: [], leftover: null };
  }, [cls.id, presentKey, mode, noRepeat, nonce]);

  // a changed class / attendance / mode invalidates the shown selection and the trio choice
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on these keys only
  useEffect(() => {
    setDrawn(null);
    setTrio(false);
  }, [cls.id, mode]);

  const pairsLeft = noRepeat ? remainingPairs(round.pairs, cls.spoken) : round.pairs;
  const pool = candidates(cls.students, cls.spoken, noRepeat);
  const leftover =
    mode === 'pairs' && round.leftover && !(noRepeat && cls.spoken.includes(round.leftover))
      ? round.leftover
      : null;

  // slices of the wheel: ids of one pair / one student
  const slices: string[][] = mode === 'pairs' ? pairsLeft : pool.map((id) => [id]);

  const present = cls.students.filter((x) => x.present).length;
  const empty: 'nobody' | 'done' | null =
    slices.length > 0 ? null : present === 0 ? 'nobody' : 'done';

  /** call with the slice that was drawn */
  const onResult = (slice: string[]) => {
    const members = trio && leftover && mode === 'pairs' ? [...slice, leftover] : slice;
    setDrawn(members);
    if (trio) setTrio(false);
    if (noRepeat) markSpoken(members);
    else setNonce((n) => n + 1); // fresh random pairs for the next spin
  };

  const newRound = () => {
    resetSpoken();
    setNonce((n) => n + 1);
    setDrawn(null);
    setTrio(false);
  };

  return {
    slices,
    labels: slices.map((ids) => ids.map(nameOf).join(' & ')),
    nameOf,
    drawn,
    clearDrawn: () => setDrawn(null),
    leftover,
    leftoverName: leftover ? nameOf(leftover) : null,
    trio,
    setTrio,
    empty,
    onResult,
    newRound,
    reset: () => {
      setDrawn(null);
      setTrio(false);
      setNonce((n) => n + 1);
    },
  };
}
