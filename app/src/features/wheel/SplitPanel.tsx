import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from '../../data/store';
import { confetti, motionReduced } from '../../lib/confetti';
import { cryptoInt } from '../../lib/random';
import { initAudio, playFanfare, playTick } from '../../lib/sound';
import { makeGroups } from '../sprechen/selection';

const FIRST_STOP_MS = 800;
const TICK_MS = 70;

/**
 * Splits everybody present into pairs / threes / fours in one go, shown as a slot machine:
 * every seat is a reel that spins and then stops, one after another. Names stay on the device.
 */
export function SplitPanel() {
  const { t } = useTranslation();
  const cls = useStore((s) => s.activeClass());
  const sound = useStore((s) => s.settings.sound);
  const fullMotion = useStore((s) => s.settings.fullMotion);
  const present = cls.students.filter((x) => x.present);
  const [size, setSize] = useState(2);
  const [groups, setGroups] = useState<string[][]>([]);
  const [revealed, setRevealed] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [rolling, setRolling] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const nameOf = (id: string) => cls.students.find((x) => x.id === id)?.name ?? '?';
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  // a changed class or attendance invalidates the shown groups
  const key = `${cls.id}:${present.map((x) => x.id).join(',')}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on class / attendance change only
  useEffect(() => {
    stop();
    setGroups([]);
    setSpinning(false);
    setRevealed(0);
  }, [key]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: stop only touches a ref
  useEffect(() => stop, []);

  const finish = () => {
    stop();
    setSpinning(false);
    if (sound) playFanfare();
    confetti(fullMotion);
  };

  const split = () => {
    if (spinning || present.length < 2) return;
    initAudio();
    const g = makeGroups(
      present.map((x) => x.id),
      size,
      cryptoInt,
    );
    const total = g.reduce((n, x) => n + x.length, 0);
    setGroups(g);
    if (motionReduced(fullMotion)) {
      setRevealed(total);
      finish();
      return;
    }
    const step = Math.min(350, 2600 / total);
    const t0 = performance.now();
    setRevealed(0);
    setSpinning(true);
    stop();
    timer.current = setInterval(() => {
      const el = performance.now() - t0;
      const done = Math.max(0, Math.min(total, Math.floor((el - FIRST_STOP_MS) / step) + 1));
      setRevealed((prev) => {
        if (done > prev && sound) playTick(560);
        return done;
      });
      setRolling(
        Array.from({ length: total }, () => present[cryptoInt(present.length)]?.name ?? ''),
      );
      if (sound && done < total) playTick(720);
      if (done >= total) finish();
    }, TICK_MS);
  };

  const label = (ids: string[], i: number) =>
    ids.length === 2 ? t('pairs.pairNo', { n: i + 1 }) : t('pairs.groupNo', { n: i + 1 });
  const copy = () => {
    const text = groups.map((g, i) => `${label(g, i)}: ${g.map(nameOf).join(' & ')}`).join('\n');
    void navigator.clipboard?.writeText(text);
  };

  let seat = 0;
  return (
    <section className="flex w-full flex-col gap-4" aria-label={t('mode.pairs')}>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 font-bold">
          {t('pairs.groupSize')}
          <select
            value={size}
            disabled={spinning}
            onChange={(e) => setSize(Number(e.target.value))}
            className="rounded-button border border-field-border bg-surface px-2 py-1.5"
          >
            <option value={2}>{t('pairs.size2')}</option>
            <option value={3}>{t('pairs.size3')}</option>
            <option value={4}>{t('pairs.size4')}</option>
          </select>
        </label>
        <span className="text-muted">
          {t('wheel.active')} {present.length}
        </span>
      </div>

      <button
        type="button"
        onClick={split}
        disabled={spinning || present.length < 2}
        className="w-full max-w-md press rounded-2xl bg-accent px-6 py-4 text-xl font-black text-white disabled:opacity-50"
      >
        🎰 {t('pairs.split')}
      </button>
      {present.length < 2 && <p className="text-muted">{t('toast.needTwo')}</p>}

      {groups.length > 0 && (
        <>
          <p className="flex items-center gap-3 text-muted" aria-live="polite">
            {!spinning && t('toast.groupsMade', { n: groups.length })}
            {!spinning && (
              <button
                type="button"
                onClick={copy}
                className="rounded-button border border-field-border bg-surface px-3 py-1 font-bold text-ink"
              >
                {t('pairs.copy')}
              </button>
            )}
          </p>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {groups.map((g, gi) => (
              <li
                key={g.join()}
                className="rounded-card bg-surface p-4 shadow-card"
                data-testid="split-group"
              >
                <p className="mb-2 font-extrabold text-accent">{label(g, gi)}</p>
                <ul className="grid gap-1.5">
                  {g.map((id) => {
                    const n = seat++;
                    const stopped = n < revealed;
                    return (
                      <li
                        key={id}
                        className={`overflow-hidden rounded-button border-2 px-3 py-2 text-xl font-extrabold ${
                          stopped
                            ? 'border-good bg-accent-soft'
                            : 'border-field-border bg-bg blur-[1.5px]'
                        }`}
                      >
                        <span className="block truncate">
                          {stopped ? nameOf(id) : (rolling[n] ?? '—')}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
