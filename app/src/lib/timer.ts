/** Pure timer logic (SPK-05): zones, formatting, sanitising. The component only draws it. */
export type Zone = 'red' | 'yellow' | 'green' | 'over';
export type Part = 'teil1' | 'teil2' | 'teil3';

export interface TimerConfig {
  /** zone from `at` minutes on, sorted by `at`; the first one starts at 0 */
  stops: { at: number; zone: Exclude<Zone, 'over'> }[];
  /** minutes after which the time is over; 0 = no limit */
  max: number;
  /** preparation in minutes, 0 = off */
  prep: number;
}

/** Defaults from SPK-05; the Teil 2 zones are the user's decision (Nov 2026). */
export const DEFAULT_TIMERS: Record<Part, TimerConfig> = {
  teil1: {
    stops: [
      { at: 0, zone: 'green' },
      { at: 1.5, zone: 'yellow' },
    ],
    max: 2,
    prep: 0,
  },
  teil2: {
    stops: [
      { at: 0, zone: 'red' },
      { at: 1.5, zone: 'yellow' },
      { at: 3, zone: 'green' },
    ],
    max: 5,
    prep: 0,
  },
  teil3: {
    stops: [
      { at: 0, zone: 'green' },
      { at: 5, zone: 'yellow' },
    ],
    max: 6,
    prep: 0,
  },
};

export function zoneAt(sec: number, cfg: TimerConfig): Zone {
  if (cfg.max > 0 && sec >= cfg.max * 60) return 'over';
  let zone: Zone = cfg.stops[0]?.zone ?? 'green';
  for (const s of cfg.stops) if (sec >= s.at * 60) zone = s.zone;
  return zone;
}

/** m:ss. `ceil` rounds up (countdowns), otherwise down (elapsed time). */
export function formatTime(sec: number, ceil = false): string {
  const v = Math.max(0, ceil ? Math.ceil(sec) : Math.floor(sec));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
}

const num = (v: unknown, d: number, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

/** Keeps the zone layout of the defaults and only takes valid times: stops rise, max is after them. */
export function sanitizeTimer(raw: unknown, base: TimerConfig): TimerConfig {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<TimerConfig>;
  const rawStops = Array.isArray(r.stops) ? r.stops : [];
  let prev = 0;
  const stops = base.stops.map((b, i) => {
    if (i === 0) return { at: 0, zone: b.zone };
    const at = Math.max(prev + 0.05, num(rawStops[i]?.at, b.at, 0.05, 60));
    prev = at;
    return { at, zone: b.zone };
  });
  let max = num(r.max, base.max, 0, 120);
  if (max > 0 && max <= prev) max = prev + 0.5;
  return { stops, max, prep: num(r.prep, base.prep, 0, 10) };
}
