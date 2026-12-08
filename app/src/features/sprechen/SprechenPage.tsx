import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ClassPanel } from '../../components/ClassPanel';
import { WheelStage, type WheelStageHandle } from '../../components/wheel/WheelStage';
import { useStore } from '../../data/store';
import { Teil1 } from './Teil1';
import { type LogEntry, Teil2 } from './Teil2';
import { Teil3Group, Teil3Pair } from './Teil3';
import { type DrawMode, useParticipants } from './useParticipants';

const PARTS = ['1', '2', '3'] as const;
type PartId = (typeof PARTS)[number];
const READY: Record<PartId, boolean> = { '1': true, '2': true, '3': true };

export function SprechenHub() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="mb-6 text-3xl font-extrabold">{t('sprechen.title')}</h1>
      <p className="mb-4 text-muted">{t('sprechen.parts')}</p>
      <div className="grid gap-4 sm:grid-cols-3">
        {PARTS.map((p) => (
          <Link
            key={p}
            to={`/sprechen/${p}`}
            className="press-soft rounded-[1.25rem] border-2 border-field-border bg-surface p-5"
          >
            <h2 className="text-2xl font-bold">{t('sprechen.part', { n: p })}</h2>
            <p className="text-muted">{t(`sprechen.teil${p}` as const)}</p>
            {!READY[p] && <p className="mt-2 font-bold text-good">{t('home.soon')}</p>}
          </Link>
        ))}
      </div>
      <Link
        to="/sprechen-ai"
        className="press-soft mt-4 block rounded-[1.25rem] border-2 border-accent bg-accent-soft p-5"
      >
        <h2 className="text-2xl font-bold">🎙 {t('spa.title')}</h2>
        <p className="text-muted">{t('spa.card')}</p>
      </Link>
    </main>
  );
}

export function SprechenPage() {
  const { part } = useParams();
  if (!PARTS.includes(part as PartId)) return <Navigate to="/sprechen" replace />;
  return <Lesson part={part as PartId} />;
}

function Lesson({ part }: { part: PartId }) {
  const { t } = useTranslation();
  const settings = useStore((s) => s.settings);
  const setNoRepeat = useStore((s) => s.setNoRepeat);
  const stage = useRef<WheelStageHandle>(null);
  const [chosen, setChosen] = useState<DrawMode | 'group'>('pairs');
  // Teil 3 has no "one by one" but has "whole group"; Teil 1/2 the other way round
  const mode: DrawMode | 'group' =
    part === '3' ? (chosen === 'single' ? 'pairs' : chosen) : chosen === 'group' ? 'pairs' : chosen;
  const modes = part === '3' ? (['pairs', 'group'] as const) : (['pairs', 'single'] as const);
  const [spinning, setSpinning] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);
  const p = useParticipants(mode === 'group' ? 'pairs' : mode);
  const cls = useStore((st) => st.activeClass());
  // The wheel keeps showing the slices it was spun with until something else changes the list.
  const [frozen, setFrozen] = useState<string[][] | null>(null);
  const justDrew = useRef(false);
  const slicesKey = p.slices.map((x) => x.join('+')).join('|');
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the list changes
  useEffect(() => {
    if (justDrew.current) justDrew.current = false;
    else setFrozen(null);
  }, [slicesKey]);
  const shown = frozen ?? p.slices;
  const clear = () => setFrozen(null);

  const spin = () => {
    if (spinning) return;
    justDrew.current = false;
    setFrozen(p.slices);
    void stage.current?.spin();
  };
  const onResult = (idx: number) => {
    const slice = shown[idx];
    if (!slice) return;
    justDrew.current = true;
    p.onResult(slice);
  };

  const emptyTitle = p.empty === 'nobody' ? t('sprechen.nobody') : t('sprechen.roundDone');
  const emptyHint = p.empty === 'nobody' ? t('sprechen.nobodyHint') : t('sprechen.roundDoneHint');
  const names = p.drawn?.map(p.nameOf) ?? [];

  return (
    <main className="mx-auto max-w-7xl p-4">
      <nav aria-label={t('sprechen.parts')} className="mb-4 flex flex-wrap items-center gap-2">
        <Link to="/sprechen" className="me-2 text-lead font-extrabold">
          {t('sprechen.title')}
        </Link>
        {PARTS.map((n) => (
          <Link
            key={n}
            to={`/sprechen/${n}`}
            aria-current={n === part ? 'page' : undefined}
            className={`rounded-button px-4 py-2 font-bold ${n === part ? 'bg-accent text-white' : 'border border-field-border bg-surface'}`}
          >
            {t('sprechen.part', { n })}
          </Link>
        ))}
        <span className="text-muted">{t(`sprechen.teil${part}` as const)}</span>
      </nav>

      <fieldset className="mb-4 flex items-center gap-2">
        <legend className="sr-only">{t('sprechen.mode')}</legend>
        {modes.map((m) => (
          <label
            key={m}
            className={`cursor-pointer rounded-button px-4 py-2 font-bold ${mode === m ? 'bg-accent text-white' : 'border border-field-border bg-surface'}`}
          >
            <input
              type="radio"
              name="mode"
              checked={mode === m}
              onChange={() => {
                setChosen(m);
                clear();
              }}
              className="sr-only"
            />
            {t(`sprechen.mode.${m}` as const)}
          </label>
        ))}
      </fieldset>
      {mode === 'group' ? (
        <Teil3Group students={cls.students.filter((x) => x.present)} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[36rem_minmax(0,1fr)]">
          <section className="flex flex-col items-center gap-4">
            <WheelStage
              ref={stage}
              labels={shown.map((ids) => ids.map(p.nameOf).join(' & '))}
              emptyTitle={emptyTitle}
              emptyHint={emptyHint}
              sound={settings.sound}
              onResult={onResult}
              onSpinningChange={setSpinning}
            />

            {p.empty === 'done' ? (
              <button
                type="button"
                onClick={p.newRound}
                className="w-full press rounded-2xl bg-accent px-6 py-4 text-xl font-black text-white"
              >
                {t('sprechen.newRound')}
              </button>
            ) : (
              <button
                type="button"
                onClick={spin}
                disabled={spinning || p.slices.length === 0}
                className="w-full press rounded-2xl bg-accent px-6 py-4 text-xl font-black text-white disabled:opacity-50"
              >
                🎡 {t('wheel.spin')}
              </button>
            )}

            {p.leftoverName && (
              <div className="w-full rounded-card border border-field-border bg-surface p-3 text-sm">
                <p className="font-bold">{t('sprechen.leftover', { name: p.leftoverName })}</p>
                <p className="text-muted">{t('sprechen.leftoverHint')}</p>
                {p.slices.length > 0 && (
                  <label className="mt-2 flex items-center gap-2 font-bold">
                    <input
                      type="checkbox"
                      checked={p.trio}
                      onChange={(e) => p.setTrio(e.target.checked)}
                      className="size-5"
                    />
                    {t('sprechen.makeTrio')}
                  </label>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              <label className="flex items-center gap-2 text-sm font-bold">
                <input
                  type="checkbox"
                  checked={settings.noRepeat}
                  onChange={(e) => setNoRepeat(e.target.checked)}
                  className="size-5"
                />
                {t('sprechen.noRepeat')}
              </label>
              <button
                type="button"
                onClick={() => {
                  p.newRound();
                  clear();
                }}
                className="rounded-button border border-field-border bg-surface px-3 py-1.5 text-sm font-bold"
              >
                {t('sprechen.newRound')}
              </button>
            </div>
          </section>

          <section className="min-w-0">
            {p.drawn ? (
              <div className="flex flex-col gap-4">
                <p className="text-heading font-extrabold" aria-live="polite">
                  {t('sprechen.drawn')} {names.join(' · ')}
                </p>
                {part === '1' && <Teil1 names={names} />}
                {part === '2' && (
                  <Teil2
                    names={names}
                    log={log}
                    onLog={(e) => setLog((l) => [e, ...l].slice(0, 200))}
                    onClearLog={() => setLog([])}
                  />
                )}
                {part === '3' && <Teil3Pair names={names} />}
              </div>
            ) : (
              <p className="rounded-card bg-surface p-8 text-center text-lead text-muted shadow-card">
                {t('sprechen.spinFirst')}
              </p>
            )}
          </section>
        </div>
      )}

      <details className="mt-6">
        <summary className="cursor-pointer font-bold">{t('side.title')}</summary>
        <div className="mt-2 max-w-md">
          <ClassPanel onChange={() => clear()} />
        </div>
      </details>
    </main>
  );
}
