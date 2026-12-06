import { cryptoFloat, cryptoInt } from '../../../lib/random';
import { initAudio, playFanfare, playTick } from '../../../lib/sound';
import {
  pickColor,
  planSpin,
  sliceUnderPointer,
  spinPosition,
  spinVelocity,
  TAU,
} from './geometry';
import { type PointerState, pegContact, stepPointer } from './pointer';

export interface Theme {
  rim: string;
  rimStroke: string;
  hub: string;
  text: string;
  textMuted: string;
  font: string;
}

export interface EmptyText {
  title: string;
  hint: string;
}

export interface EngineOptions {
  canvas: HTMLCanvasElement;
  pointer: HTMLElement;
  /** called with the name under the pointer while the wheel moves */
  onPointerName: (name: string | null) => void;
  theme: () => Theme;
}

/** Canvas wheel with physics and sound. No React in here (docs/ARCHITECTURE.md §3). */
export class WheelEngine {
  private ctx: CanvasRenderingContext2D;
  private names: string[] = [];
  private empty: EmptyText = { title: '', hint: '' };
  private rotation = 0;
  private spinning = false;
  private ptr: PointerState = { th: 0, w: 0 };
  private ptrHold: number | null = null;
  private ptrRaf: number | null = null;
  private spinRaf: number | null = null;

  constructor(private o: EngineOptions) {
    const ctx = o.canvas.getContext('2d');
    if (!ctx) throw new Error('2d canvas not available');
    this.ctx = ctx;
    o.pointer.style.transition = 'none';
  }

  get isSpinning() {
    return this.spinning;
  }

  setContent(names: string[], empty: EmptyText) {
    this.names = names;
    this.empty = empty;
    if (!this.spinning) this.resetPointer();
    this.draw();
  }

  resize() {
    const box = this.o.canvas.parentElement;
    if (!box) return;
    const size = Math.min(box.clientWidth, box.clientHeight) || 520;
    const dpr = window.devicePixelRatio || 1;
    this.o.canvas.width = size * dpr;
    this.o.canvas.height = size * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  destroy() {
    if (this.spinRaf) cancelAnimationFrame(this.spinRaf);
    if (this.ptrRaf) cancelAnimationFrame(this.ptrRaf);
  }

  private get size() {
    return this.o.canvas.width / (window.devicePixelRatio || 1);
  }

  draw() {
    const ctx = this.ctx;
    const w = this.size;
    if (!w) return;
    const th = this.o.theme();
    const cx = w / 2;
    const radius = cx - 14;
    ctx.clearRect(0, 0, w, w);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cx, radius + 9, 0, TAU);
    ctx.fillStyle = th.rim;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = th.rimStroke;
    ctx.stroke();
    ctx.restore();

    const n = this.names.length;
    if (n === 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cx, radius, 0, TAU);
      ctx.fillStyle = th.hub;
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = th.text;
      ctx.font = `800 17px ${th.font}`;
      ctx.fillText(this.empty.title, cx, cx - 12, radius * 1.6);
      ctx.font = `600 13px ${th.font}`;
      ctx.fillStyle = th.textMuted;
      ctx.fillText(this.empty.hint, cx, cx + 14, radius * 1.6);
      ctx.restore();
      this.o.onPointerName(null);
      return;
    }

    const slice = TAU / n;
    const hi = sliceUnderPointer(n, this.rotation);
    this.o.onPointerName(this.names[hi] ?? null);

    this.names.forEach((name, i) => {
      const a0 = this.rotation + i * slice;
      const a1 = a0 + slice;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cx);
      ctx.arc(cx, cx, radius, a0, a1);
      ctx.closePath();
      ctx.fillStyle = pickColor(i, n);
      ctx.fill();
      if (i === hi) {
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fill();
      }
      ctx.lineWidth = n > 1 ? 2 : 0;
      ctx.strokeStyle = th.hub;
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(cx, cx);
      ctx.rotate(a0 + slice / 2);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      const fs = Math.max(11, Math.min(18, Math.floor((radius * 0.54) / Math.max(7.5, n * 0.45))));
      ctx.font = `800 ${fs}px ${th.font}`;
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetX = 1;
      ctx.shadowOffsetY = 1;
      const maxW = radius - 72;
      let label = name;
      while (ctx.measureText(label).width > maxW && label.length > 4) label = label.slice(0, -1);
      if (label !== name) label = `${label.trim()}…`;
      ctx.fillText(label, radius - 20, 0);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a0) * (radius - 4), cx + Math.sin(a0) * (radius - 4), 4, 0, TAU);
      ctx.fillStyle = '#f8fafc';
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = 3;
      ctx.fill();
      ctx.restore();
    });
  }

  private applyPointer() {
    this.o.pointer.style.transform = `rotate(${this.ptr.th}rad)`;
  }

  resetPointer() {
    if (this.ptrRaf) cancelAnimationFrame(this.ptrRaf);
    this.ptrRaf = null;
    this.ptr = { th: 0, w: 0 };
    this.ptrHold = null;
    this.applyPointer();
  }

  private settlePointer(hold: number | null) {
    if (this.ptrRaf) cancelAnimationFrame(this.ptrRaf);
    this.ptrHold = hold;
    let last = performance.now();
    const loop = (now: number) => {
      stepPointer(this.ptr, (now - last) / 1000, this.ptrHold);
      this.applyPointer();
      last = now;
      const target = this.ptrHold ?? 0;
      if (Math.abs(this.ptr.th - target) > 0.002 || Math.abs(this.ptr.w) > 0.02) {
        this.ptrRaf = requestAnimationFrame(loop);
      } else {
        this.ptr = { th: target, w: 0 };
        this.applyPointer();
        this.ptrRaf = null;
      }
    };
    this.ptrRaf = requestAnimationFrame(loop);
  }

  /**
   * Spins and resolves with the index of the winner in the current list.
   * `fullMotion` ignores the system reduced-motion setting (decision from the old site: the wheel
   * used to spin 2 s instead of 5 s because of it).
   */
  spin(opts: { sound: boolean; reducedMotion: boolean }): Promise<number> {
    const n = this.names.length;
    if (this.spinning || n === 0) return Promise.reject(new Error('cannot spin'));
    initAudio();
    this.spinning = true;
    const plan = planSpin(n, this.rotation, cryptoInt, cryptoFloat);
    const start = this.rotation;
    const target = start + plan.total;
    const duration = opts.reducedMotion ? 900 : 5000;
    const t0 = performance.now();
    let lastPassed = sliceUnderPointer(n, this.rotation);
    this.resetPointer();
    const box = this.o.canvas.parentElement;
    let lastTickAt = 0;
    let tension = false;
    let prevNow = t0;

    return new Promise<number>((resolve) => {
      const frame = (now: number) => {
        const p = Math.min(1, (now - t0) / duration);
        const prevRot = this.rotation;
        this.rotation = start + plan.total * spinPosition(p);
        const idx = sliceUnderPointer(n, this.rotation);
        if (idx !== lastPassed && n > 1) {
          lastPassed = idx;
          if (opts.sound && now - lastTickAt > 28) {
            lastTickAt = now;
            playTick(380 + 420 * spinVelocity(p)); // pitch falls as the wheel slows down
          }
        }
        const pegR = this.size / 2 - 18;
        stepPointer(this.ptr, (now - prevNow) / 1000, pegContact(prevRot, this.rotation, n, pegR));
        this.applyPointer();
        prevNow = now;
        if (!tension && p > 0.65) {
          tension = true;
          box?.classList.add('wheel-tension');
        }
        this.draw();
        if (p < 1) {
          this.spinRaf = requestAnimationFrame(frame);
          return;
        }
        this.rotation = target;
        this.draw();
        box?.classList.remove('wheel-tension');
        this.settlePointer(pegContact(this.rotation, this.rotation, n, pegR));
        // a beat of silence before the reveal
        setTimeout(
          () => {
            this.spinning = false;
            if (opts.sound) playFanfare();
            resolve(plan.winnerIndex);
          },
          opts.reducedMotion ? 0 : 450,
        );
      };
      this.spinRaf = requestAnimationFrame(frame);
    });
  }
}
