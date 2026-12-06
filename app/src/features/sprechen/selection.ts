import type { Rng } from '../../lib/random';

/** Pure participant selection for Sprechen (SPK-01, SPK-04); the random source is injected for tests. */

export function shuffle<T>(list: readonly T[], int: Rng): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(i + 1);
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

export interface PairRound {
  pairs: string[][];
  /** with an odd number of people: the one without a partner */
  leftover: string | null;
}

/** Random pairs, as on the exam. An odd person out is reported, not hidden. */
export function formPairs(ids: readonly string[], int: Rng): PairRound {
  const sh = shuffle(ids, int);
  const pairs: string[][] = [];
  for (let i = 0; i + 1 < sh.length; i += 2) pairs.push([sh[i] as string, sh[i + 1] as string]);
  return { pairs, leftover: sh.length % 2 === 1 ? (sh[sh.length - 1] as string) : null };
}

/**
 * Splits everybody into groups of about `size` without a group of one:
 * 9 people by 2 -> three pairs and one trio; 7 by 3 -> 4 + 3.
 */
export function makeGroups(ids: readonly string[], size: number, int: Rng): string[][] {
  const sh = shuffle(ids, int);
  let g = Math.max(1, Math.ceil(sh.length / size));
  while (g > 1 && Math.floor(sh.length / g) < 2) g--;
  const groups: string[][] = Array.from({ length: g }, () => []);
  sh.forEach((id, i) => {
    (groups[i % g] as string[]).push(id);
  });
  return groups;
}

/** Who can still be drawn: present, and (if `noRepeat`) not yet spoken in this round. */
export function candidates(
  students: readonly { id: string; present: boolean }[],
  spoken: readonly string[],
  noRepeat: boolean,
): string[] {
  const done = new Set(spoken);
  return students.filter((s) => s.present && !(noRepeat && done.has(s.id))).map((s) => s.id);
}

/** Pairs of the round that are still to come (a pair is done when all its members have spoken). */
export function remainingPairs(pairs: readonly string[][], spoken: readonly string[]): string[][] {
  const done = new Set(spoken);
  return pairs.filter((p) => !p.every((id) => done.has(id)));
}

/** Next unused item of a bag; refills (reshuffled) when it is empty. Used for Zusatzfragen, Situationen... */
export function drawFromBag<T>(
  all: readonly T[],
  used: readonly T[],
  int: Rng,
): { item: T; used: T[] } | null {
  if (all.length === 0) return null;
  let pool = all.filter((x) => !used.includes(x));
  let usedNow = [...used];
  if (pool.length === 0) {
    pool = [...all];
    usedNow = [];
  }
  const item = pool[int(pool.length)] as T;
  return { item, used: [...usedNow, item] };
}

/** `count` different photos of one theme (a pair gets two different photos). Prefers photos not shown yet. */
export function pickPhotos(
  files: readonly string[],
  count: number,
  shown: readonly string[],
  int: Rng,
): string[] {
  const fresh = files.filter((f) => !shown.includes(f));
  const pool = fresh.length >= count ? fresh : [...files];
  return shuffle(pool, int).slice(0, Math.min(count, pool.length));
}

/** `count` situations for `count` groups: all different while there are enough, then it refills (SPK-04). */
export function assignSituations(ids: readonly string[], count: number, int: Rng): string[] {
  const out: string[] = [];
  let used: string[] = [];
  for (let i = 0; i < count; i++) {
    const r = drawFromBag(ids, used, int);
    if (!r) break;
    used = r.used;
    out.push(r.item);
  }
  return out;
}
