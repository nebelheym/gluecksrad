import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClassPanel } from '../../components/ClassPanel';
import { WheelStage, type WheelStageHandle } from '../../components/wheel/WheelStage';
import { useStore } from '../../data/store';
import type { ClassRecord, Student } from '../../data/types';
import { useFrozen } from '../../lib/useFrozen';
import { SplitPanel } from './SplitPanel';

const eligibleOf = (c: ClassRecord, excludeWheel: boolean): Student[] =>
  c.students.filter((x) => x.present && !(excludeWheel && c.wheelExcl.includes(x.id)));

const keyOf = (cls: string, list: Student[]) =>
  `${cls}:${list.map((x) => `${x.id}\u0000${x.name}`).join('|')}`;

export function WheelPage() {
  const { t } = useTranslation();
  const s = useStore();
  const cls = s.activeClass();
  const [pointerName, setPointerName] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<Student | null>(null);
  const [tab, setTab] = useState<'wheel' | 'pairs'>('wheel');
  const stage = useRef<WheelStageHandle>(null);

  const present = cls.students.filter((x) => x.present);
  const eligible = eligibleOf(cls, s.settings.excludeWheel);
  const { shown, freeze, clear } = useFrozen(eligible, (l) => keyOf(cls.id, l));

  const onResult = (idx: number) => {
    const won = shown[idx];
    if (!won) return;
    const list = shown;
    s.recordWinner(won.id);
    setWinner(won);
    // keep the wheel as it was; the winner disappears at the next spin
    const st = useStore.getState();
    const after = st.activeClass();
    freeze(list, keyOf(after.id, eligibleOf(after, st.settings.excludeWheel)));
  };

  const spin = () => {
    if (spinning) return;
    setWinner(null);
    freeze(eligible, keyOf(cls.id, eligible)); // the wheel shows exactly what can win
    void stage.current?.spin();
  };

  const none = cls.students.length === 0;
  const winnerCalled = winner ? cls.wheelExcl.includes(winner.id) : false;
  const called = present.filter((x) => cls.wheelExcl.includes(x.id)).length;

  return (
    <main className="mx-auto grid max-w-7xl gap-6 p-4 lg:grid-cols-[1fr_22rem]">
      <section className="flex flex-col items-center gap-4">
        <div role="tablist" className="flex gap-2">
          {(['wheel', 'pairs'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              disabled={spinning}
              onClick={() => setTab(id)}
              className="rounded-button border-2 border-field-border px-4 py-2 font-extrabold aria-selected:border-accent aria-selected:bg-accent-soft"
            >
              {t(`mode.${id}` as const)}
            </button>
          ))}
        </div>
        {tab === 'pairs' && <SplitPanel />}
        <div hidden={tab !== 'wheel'} className="flex w-full flex-col items-center gap-4">
          <p className="text-muted" aria-live="polite">
            {t('wheel.pointer')}{' '}
            <strong className="text-ink">{pointerName ?? t('wheel.ready')}</strong>
            {' · '}
            {t('wheel.active')} {eligible.length} / {present.length}
          </p>

          <WheelStage
            ref={stage}
            labels={shown.map((x) => x.name)}
            emptyTitle={none ? t('wheel.noNames') : t('wheel.allCalled')}
            emptyHint={none ? t('wheel.noNamesHint') : t('wheel.allCalledHint')}
            sound={s.settings.sound}
            onResult={onResult}
            onSpinningChange={setSpinning}
            onPointerName={setPointerName}
          />

          <button
            type="button"
            onClick={spin}
            disabled={spinning || eligible.length === 0}
            className="w-full max-w-md press rounded-2xl bg-accent px-6 py-4 text-xl font-black text-white disabled:opacity-50"
          >
            🎡 {t('wheel.spin')}
          </button>

          {winner && (
            <div
              className="w-full max-w-md rounded-card border-2 border-accent bg-surface p-5 text-center shadow-card"
              aria-live="polite"
            >
              <p className="font-bold text-good">{t('winner.label')}</p>
              <h2 className="my-2 break-words text-4xl font-extrabold">{winner.name}</h2>
              <p className="mb-3 text-muted">
                {winnerCalled ? t('winner.removed') : t('winner.stays')}
              </p>
              {winnerCalled ? (
                <button
                  type="button"
                  onClick={() => s.markCalled(winner.id, false)}
                  className="rounded-button border border-field-border px-4 py-2 font-bold"
                >
                  {t('winner.keep')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    s.setExcludeWheel(true);
                    s.markCalled(winner.id, true);
                  }}
                  className="press rounded-2xl bg-accent px-4 py-2 font-black text-white"
                >
                  {t('winner.markCalled')}
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-4">
            <label className="flex items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={s.settings.excludeWheel}
                onChange={(e) => s.setExcludeWheel(e.target.checked)}
                className="size-5"
              />
              {t('wheel.exclude')}
            </label>
            <button
              type="button"
              disabled={called === 0}
              onClick={() => {
                s.resetRound();
                setWinner(null);
                clear();
              }}
              className="rounded-button border border-field-border px-3 py-1.5 font-bold disabled:opacity-50"
            >
              {t('wheel.reset', { n: called })}
            </button>
            <button
              type="button"
              aria-pressed={s.settings.sound}
              title={t('sound.title')}
              onClick={() => s.setSound(!s.settings.sound)}
              className="rounded-button border border-field-border px-3 py-1.5 font-bold"
            >
              {s.settings.sound ? `🔊 ${t('sound.on')}` : `🔇 ${t('sound.off')}`}
            </button>
            <button
              type="button"
              aria-pressed={!!s.settings.fullMotion}
              onClick={() => s.setFullMotion(!s.settings.fullMotion)}
              className="rounded-button border border-field-border px-3 py-1.5 font-bold aria-pressed:border-accent aria-pressed:bg-accent-soft"
            >
              ✨ {t('motion.full')}
            </button>
          </div>

          {cls.history.length > 0 && (
            <div className="w-full max-w-md">
              <div className="mb-1 flex items-center justify-between">
                <h3 className="font-bold">{t('history.title')}</h3>
                <button
                  type="button"
                  onClick={s.clearHistory}
                  className="text-sm text-muted underline"
                >
                  {t('history.clear')}
                </button>
              </div>
              <ol className="flex flex-wrap gap-1.5">
                {cls.history.map((name, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: names repeat; history is append-only
                  <li key={i} className="rounded-full bg-surface px-2.5 py-0.5 text-sm shadow-card">
                    {name}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </section>

      <aside>
        <ClassPanel
          onChange={() => {
            setWinner(null);
            clear();
          }}
        />
      </aside>
    </main>
  );
}
