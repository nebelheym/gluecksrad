import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from '../data/store';
import { initAudio, playStart, playZoneCue } from '../lib/sound';
import {
  DEFAULT_TIMERS,
  formatTime,
  type Part,
  sanitizeTimer,
  type TimerConfig,
  type Zone,
  zoneAt,
} from '../lib/timer';

type Phase = 'idle' | 'prep' | 'running' | 'paused' | 'done';

const LOOK: Record<Zone | 'idle' | 'prep', string> = {
  idle: 'border-field-border bg-surface text-ink',
  prep: 'border-easy bg-easy-bg text-easy',
  red: 'border-again bg-again-bg text-again',
  yellow: 'border-hard bg-hard-bg text-hard',
  green: 'border-good bg-good-bg text-good',
  over: 'border-accent bg-accent-soft text-accent',
};

interface Props {
  part: Part;
  /** called when the timer is stopped with the elapsed seconds */
  onStop?: (seconds: number) => void;
  /** change it to reset the timer (e.g. the next person is up) */
  resetKey?: string | number;
}

/** Big timer with zones, optional preparation, Space = start/pause (SPK-05). */
export function Timer({ part, onStop, resetKey }: Props) {
  const { t } = useTranslation();
  const timers = useStore((s) => s.settings.timers);
  const sound = useStore((s) => s.settings.sound);
  const setTimer = useStore((s) => s.setTimer);
  const setSound = useStore((s) => s.setSound);
  const cfg = sanitizeTimer(timers[part], DEFAULT_TIMERS[part]);

  const [phase, setPhase] = useState<Phase>('idle');
  const [, setTick] = useState(0);
  const m = useRef({ t0: 0, acc: 0, prepEnd: 0, zone: 'red' as Zone });
  const iv = useRef<ReturnType<typeof setInterval> | null>(null);
  const latest = useRef({ cfg, sound, onStop, phase });
  latest.current = { cfg, sound, onStop, phase };

  // PWA-02.4: the update banner stays hidden while a timer is counting
  const busy = phase === 'prep' || phase === 'running' || phase === 'paused';
  useEffect(() => {
    if (busy) document.documentElement.dataset.timer = 'on';
    else delete document.documentElement.dataset.timer;
    return () => {
      delete document.documentElement.dataset.timer;
    };
  }, [busy]);

  const elapsedMs = () =>
    latest.current.phase === 'running'
      ? m.current.acc + (performance.now() - m.current.t0)
      : m.current.acc;

  const setInterval_ = (on: boolean) => {
    if (iv.current) clearInterval(iv.current);
    iv.current = on ? setInterval(tick, 100) : null;
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: tick only reads refs
  useEffect(() => () => setInterval_(false), []);

  const beginRun = () => {
    m.current = {
      ...m.current,
      t0: performance.now(),
      acc: 0,
      zone: zoneAt(0, latest.current.cfg),
    };
    latest.current.phase = 'running';
    setPhase('running');
    if (latest.current.sound) playStart();
    setInterval_(true);
  };

  function tick() {
    const { cfg: c, sound: snd, phase: ph } = latest.current;
    if (ph === 'prep') {
      if (performance.now() >= m.current.prepEnd) beginRun();
    } else if (ph === 'running') {
      const z = zoneAt(elapsedMs() / 1000, c);
      if (z !== m.current.zone) {
        m.current.zone = z;
        if (snd && z !== 'red') playZoneCue(z);
      }
    }
    setTick((n) => n + 1);
  }

  const main = () => {
    initAudio();
    const { phase: ph, cfg: c } = latest.current;
    if (ph === 'idle' || ph === 'done') {
      m.current.acc = 0;
      if (c.prep > 0) {
        m.current.prepEnd = performance.now() + c.prep * 60000;
        latest.current.phase = 'prep';
        setPhase('prep');
        setInterval_(true);
      } else beginRun();
    } else if (ph === 'prep') beginRun();
    else if (ph === 'running') {
      m.current.acc = elapsedMs();
      latest.current.phase = 'paused';
      setPhase('paused');
      setInterval_(false);
    } else if (ph === 'paused') {
      m.current.t0 = performance.now();
      latest.current.phase = 'running';
      setPhase('running');
      setInterval_(true);
    }
  };
  const mainRef = useRef(main);
  mainRef.current = main;

  const stop = () => {
    const ph = latest.current.phase;
    if (ph !== 'running' && ph !== 'paused') return;
    m.current.acc = elapsedMs();
    latest.current.phase = 'done';
    setPhase('done');
    setInterval_(false);
    latest.current.onStop?.(Math.round(m.current.acc / 1000));
  };

  const reset = () => {
    m.current.acc = 0;
    latest.current.phase = 'idle';
    setPhase('idle');
    setInterval_(false);
  };

  // Space = start/pause (SPK-05). It also works while a button or checkbox has the focus (the teacher has
  // just clicked something); typing in text fields and dialogs is left alone. Enter still activates buttons.
  useEffect(() => {
    const TEXT =
      'textarea, select, dialog, [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="button"])';
    const mine = (e: KeyboardEvent) =>
      e.code === 'Space' && !(e.target as HTMLElement | null)?.closest?.(TEXT);
    const down = (e: KeyboardEvent) => {
      if (!mine(e)) return;
      e.preventDefault();
      if (!e.repeat) mainRef.current();
    };
    // a focused button would otherwise click itself when Space is released
    const up = (e: KeyboardEvent) => {
      if (mine(e)) e.preventDefault();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // a new person/pair or another part resets the timer
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset only when part/resetKey change
  useEffect(reset, [part, resetKey]);

  const sec = elapsedMs() / 1000;
  const zone: Zone = phase === 'idle' || phase === 'prep' ? 'red' : zoneAt(sec, cfg);
  const look = phase === 'idle' ? 'idle' : phase === 'prep' ? 'prep' : zone;
  const shown =
    phase === 'prep'
      ? formatTime((m.current.prepEnd - performance.now()) / 1000, true)
      : phase === 'idle'
        ? '0:00'
        : formatTime(sec);

  const zoneLabel = (z: Zone) => {
    if (part === 'teil2') return t(`desc.zone.${z}` as const);
    if (z === 'yellow') return t('timer.soon');
    if (z === 'over') return t('desc.zone.over');
    return t('timer.go');
  };
  const label =
    phase === 'prep' ? t('desc.prep') : phase === 'idle' ? t('desc.ready') : zoneLabel(zone);
  const mainLabel =
    phase === 'prep'
      ? t('desc.skipPrep')
      : phase === 'running'
        ? t('desc.pause')
        : phase === 'paused'
          ? t('desc.resume')
          : t('desc.start');

  return (
    <section
      aria-label={t('timer.label')}
      className={`flex flex-col items-center gap-3 rounded-card border-2 p-4 shadow-card transition-colors duration-500 ${LOOK[look]}`}
    >
      <p className="text-caption font-extrabold uppercase tracking-widest" aria-live="polite">
        {label}
      </p>
      {/* digits are never mirrored: always LTR and isolated from the surrounding text */}
      <p
        dir="ltr"
        style={{ unicodeBidi: 'isolate' }}
        className={`text-[5rem] font-black leading-none tabular-nums ${zone === 'over' && phase !== 'idle' ? 'animate-pulse' : ''}`}
      >
        {shown}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={main}
          className="press rounded-2xl bg-accent px-5 py-2.5 font-black text-white"
        >
          {mainLabel}
        </button>
        <button
          type="button"
          onClick={stop}
          disabled={phase !== 'running' && phase !== 'paused'}
          className="rounded-button border border-field-border bg-surface px-4 py-2.5 font-bold text-ink disabled:opacity-40"
        >
          {t('timer.stop')}
        </button>
        <button
          type="button"
          onClick={reset}
          disabled={phase === 'idle'}
          className="rounded-button border border-field-border bg-surface px-4 py-2.5 font-bold text-ink disabled:opacity-40"
        >
          {t('desc.timerReset')}
        </button>
        <button
          type="button"
          aria-pressed={sound}
          title={t('sound.title')}
          onClick={() => setSound(!sound)}
          className="rounded-button border border-field-border bg-surface px-3 py-2.5 font-bold text-ink"
        >
          {sound ? '🔊' : '🔇'}
          <span className="sr-only">{sound ? t('sound.on') : t('sound.off')}</span>
        </button>
      </div>
      {part === 'teil2' && phase !== 'idle' && (
        <p className="max-w-prose text-center text-lead" data-testid="zone-tip">
          <QuotedGerman text={t(`desc.tip.${phase === 'prep' ? 'prep' : zone}` as const)} />
        </p>
      )}
      <p className="text-caption text-ink-2">{t('timer.hint')}</p>
      <TimerSettings part={part} cfg={cfg} onChange={(c) => setTimer(part, c)} />
    </section>
  );
}

function TimerSettings({
  part,
  cfg,
  onChange,
}: {
  part: Part;
  cfg: TimerConfig;
  onChange: (c: TimerConfig) => void;
}) {
  const { t } = useTranslation();
  const base = DEFAULT_TIMERS[part];
  const update = (patch: { stop?: [number, number]; max?: number; prep?: number }) => {
    const stops = cfg.stops.map((s, i) =>
      patch.stop && patch.stop[0] === i ? { ...s, at: patch.stop[1] } : s,
    );
    onChange(
      sanitizeTimer({ stops, max: patch.max ?? cfg.max, prep: patch.prep ?? cfg.prep }, base),
    );
  };
  const stopLabel = (zone: string) => {
    if (part === 'teil2') return zone === 'yellow' ? t('desc.redEnd') : t('desc.yellowEnd');
    return t('timer.warnAt');
  };
  const field = (label: string, value: number, onValue: (v: number) => void, key: string) => (
    <label key={key} className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <input
        type="number"
        min={0}
        step={0.5}
        dir="ltr"
        defaultValue={value}
        key={`${key}-${value}`}
        onBlur={(e) => {
          const v = Number.parseFloat(e.target.value.replace(',', '.'));
          if (Number.isFinite(v)) onValue(v);
        }}
        className="w-20 rounded-button border border-field-border bg-surface px-2 py-1 text-end text-ink"
      />
    </label>
  );

  return (
    <details className="w-full max-w-sm text-ink">
      <summary className="cursor-pointer text-center text-sm font-bold">
        ⚙️ {t('timer.settings')}
      </summary>
      <div className="mt-2 flex flex-col gap-2 rounded-card bg-surface p-3">
        {cfg.stops.map((s, i) =>
          i === 0
            ? null
            : field(stopLabel(s.zone), s.at, (v) => update({ stop: [i, v] }), `stop${i}`),
        )}
        {field(t('desc.max'), cfg.max, (v) => update({ max: v }), 'max')}
        {field(t('desc.prepMin'), cfg.prep, (v) => update({ prep: v }), 'prep')}
      </div>
    </details>
  );
}

/** German phrases in „…“ keep their language and direction, also inside Arabic text. */
function QuotedGerman({ text }: { text: string }) {
  return text.split(/(„[^“]*“)/).map((part, i) =>
    part.startsWith('„') ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: static split of one string
      <span key={i} lang="de" dir="ltr">
        {part}
      </span>
    ) : (
      // biome-ignore lint/suspicious/noArrayIndexKey: static split of one string
      <span key={i}>{part}</span>
    ),
  );
}
