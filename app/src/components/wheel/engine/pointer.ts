import { TAU } from './geometry';

/** Spring-loaded flapper that the wheel's pegs push aside, like on a real wheel. */
export const PTR_MAX = 0.46; // max deflection in rad (~26 deg)
const PTR_K = 950; // spring stiffness
const PTR_C = 20; // damping (slightly under-damped: a little wobble)

export interface PointerState {
  th: number;
  w: number;
}

/**
 * Deflection the pegs force on the pointer between two wheel angles (null = no contact).
 * `pegRadius` is the distance of the pegs from the centre in px.
 */
export function pegContact(prevRot: number, nowRot: number, n: number, pegRadius: number) {
  if (n < 1) return null;
  const pegR = Math.max(40, pegRadius);
  const half = 13 / pegR; // half width of the pointer body at peg level (rad)
  const slice = TAU / n;
  const norm = (x: number) => {
    let r = (x + Math.PI) % TAU;
    if (r < 0) r += TAU;
    return r - Math.PI;
  };
  let req: number | null = null;
  for (let i = 0; i < n; i++) {
    const dPrev = norm(prevRot + i * slice + Math.PI / 2);
    const dNow = norm(nowRot + i * slice + Math.PI / 2);
    if (Math.abs(dNow - dPrev) > Math.PI) continue; // wrapped around, no crossing
    const lo = Math.min(dPrev, dNow);
    const hi = Math.max(dPrev, dNow);
    if (hi < -half || lo > half) continue;
    const depth = Math.min(1, Math.max(0, (dNow + half) / (2 * half)));
    const r = -PTR_MAX * depth;
    if (req === null || r < req) req = r;
  }
  return req;
}

export function stepPointer(p: PointerState, dtSeconds: number, req: number | null) {
  const dt = Math.min(dtSeconds, 0.04);
  const steps = 3;
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    p.w += (-PTR_K * p.th - PTR_C * p.w) * h;
    p.th += p.w * h;
    if (req !== null && p.th > req) {
      p.th = req;
      p.w = Math.min(p.w, 0);
    }
  }
  p.th = Math.max(-PTR_MAX, Math.min(0.25, p.th));
}
