import { WHEEL_COLORS } from '../components/wheel/engine/geometry';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
}

export const osReducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Reduced motion applies unless the teacher chose "always full animation". */
export const motionReduced = (fullMotion: boolean | undefined): boolean =>
  osReducedMotion() && !fullMotion;

let canvas: HTMLCanvasElement | null = null;
let raf = 0;

/** Confetti burst after a draw. Skipped under reduced motion. */
export function confetti(fullMotion?: boolean): void {
  if (motionReduced(fullMotion)) return;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:50';
    document.body.appendChild(canvas);
  }
  const cv = canvas;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  cv.width = innerWidth;
  cv.height = innerHeight;
  let ps: Particle[] = Array.from({ length: 85 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 260,
    y: innerHeight / 2 - 60,
    vx: (Math.random() - 0.5) * 14,
    vy: -Math.random() * 12 - 4,
    size: Math.random() * 8 + 5,
    color: WHEEL_COLORS[Math.floor(Math.random() * WHEEL_COLORS.length)] as string,
    rot: Math.random() * 360,
    vr: (Math.random() - 0.5) * 10,
  }));
  cancelAnimationFrame(raf);
  const step = () => {
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const p of ps) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.35;
      p.vx *= 0.99;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rot * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
      ctx.restore();
    }
    ps = ps.filter((p) => p.y < cv.height + 30);
    if (ps.length) raf = requestAnimationFrame(step);
    else ctx.clearRect(0, 0, cv.width, cv.height);
  };
  step();
}
