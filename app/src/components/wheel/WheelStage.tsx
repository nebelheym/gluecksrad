import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from '../../data/store';
import { confetti, motionReduced } from '../../lib/confetti';
import { type Theme, WheelEngine } from './engine/WheelEngine';

function readTheme(): Theme {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    rim: v('--color-wheel-rim'),
    rimStroke: v('--color-wheel-rim-stroke'),
    hub: v('--color-wheel-hub'),
    text: v('--color-wheel-text'),
    textMuted: v('--color-wheel-text-muted'),
    font: getComputedStyle(document.body).fontFamily,
  };
}

export interface WheelStageHandle {
  spin: () => Promise<void>;
}

interface Props {
  /** one label per slice; the caller decides what the slices are (students, pairs, ...) */
  labels: string[];
  emptyTitle: string;
  emptyHint: string;
  sound: boolean;
  /** called with the index of the drawn slice in `labels` as they were when the spin started */
  onResult: (index: number) => void;
  onSpinningChange?: (spinning: boolean) => void;
  onPointerName?: (name: string | null) => void;
}

/** Canvas wheel + pointer + hub button. Spinning is started by a click or through the handle. */
export const WheelStage = forwardRef<WheelStageHandle, Props>(function WheelStage(
  { labels, emptyTitle, emptyHint, sound, onResult, onSpinningChange, onPointerName },
  ref,
) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<WheelEngine | null>(null);
  const [spinning, setSpinning] = useState(false);
  const cb = useRef({ onResult, onSpinningChange, onPointerName });
  cb.current = { onResult, onSpinningChange, onPointerName };

  useEffect(() => {
    const canvas = canvasRef.current;
    const pointer = pointerRef.current;
    if (!canvas || !pointer) return;
    const engine = new WheelEngine({
      canvas,
      pointer,
      onPointerName: (n) => cb.current.onPointerName?.(n),
      theme: readTheme,
    });
    engineRef.current = engine;
    engine.resize();
    const ro = new ResizeObserver(() => engine.resize());
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    return () => {
      ro.disconnect();
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const joined = labels.join('\u0000');
  useEffect(() => {
    engineRef.current?.setContent(joined ? joined.split('\u0000') : [], {
      title: emptyTitle,
      hint: emptyHint,
    });
  }, [joined, emptyTitle, emptyHint]);

  const spin = async () => {
    const engine = engineRef.current;
    if (!engine || engine.isSpinning || labels.length === 0) return;
    setSpinning(true);
    cb.current.onSpinningChange?.(true);
    const fullMotion = useStore.getState().settings.fullMotion;
    const idx = await engine.spin({ sound, reducedMotion: motionReduced(fullMotion) });
    setSpinning(false);
    cb.current.onSpinningChange?.(false);
    confetti(fullMotion);
    cb.current.onResult(idx);
  };
  const spinRef = useRef(spin);
  spinRef.current = spin;
  useImperativeHandle(ref, () => ({ spin: () => spinRef.current() }), []);

  return (
    <div className="wheel-stage relative flex items-center justify-center">
      <div
        ref={pointerRef}
        aria-hidden="true"
        className="pointer-events-none absolute -top-3.5 z-20 drop-shadow-lg"
        style={{ transformOrigin: '50% 12px' }}
      >
        <svg width="54" height="62" viewBox="0 0 46 54" fill="none" aria-hidden="true">
          <path
            d="M23 52L6 16C3.5 10.5 7.5 4 13.5 4H32.5C38.5 4 42.5 10.5 40 16L23 52Z"
            fill="var(--color-accent)"
            stroke="#fff"
            strokeWidth="3"
          />
          <circle cx="23" cy="14" r="5" fill="var(--color-wheel-hub)" />
        </svg>
      </div>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={t('mode.wheel')}
        onClick={() => void spin()}
        className="size-full cursor-pointer select-none"
      />
      <button
        type="button"
        onClick={() => void spin()}
        disabled={spinning || labels.length === 0}
        className="absolute z-10 flex size-24 flex-col items-center justify-center rounded-full border-4 border-white bg-wheel-hub font-extrabold uppercase text-white shadow-card transition active:scale-95 disabled:opacity-60 sm:size-28"
      >
        <span className="text-xs text-accent">{t('wheel.center1')}</span>
        <span className="text-base">{t('wheel.center2')}</span>
      </button>
    </div>
  );
});
