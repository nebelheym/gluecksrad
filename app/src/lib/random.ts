/** Unbiased random numbers from the Web Crypto API (the wheel must be fair, docs/ARCHITECTURE.md §8). */
export type Rng = (maxExclusive: number) => number;

export function cryptoInt(max: number): number {
  if (max <= 1) return 0;
  const arr = new Uint32Array(1);
  const limit = 0xffffffff - ((0xffffffff + 1) % max);
  let v: number;
  do {
    crypto.getRandomValues(arr);
    v = arr[0] ?? 0;
  } while (v > limit);
  return v % max;
}

export function cryptoFloat(): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return (arr[0] ?? 0) / 4294967296;
}
