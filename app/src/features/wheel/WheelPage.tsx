import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../../components/Dialog';
import { useStore } from '../../data/store';
import type { Student } from '../../data/types';
import { type Theme, WheelEngine } from './engine/WheelEngine';

type Dlg = 'new' | 'rename' | 'delete' | 'reimport' | null;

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

export function WheelPage() {
  const { t } = useTranslation();
  const s = useStore();
  const cls = s.activeClass();
  const [dlg, setDlg] = useState<Dlg>(null);
  const [newName, setNewName] = useState('');
  const [message, setMessage] = useState('');
  const [pointerName, setPointerName] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<Student | null>(null);
  // The list drawn on the wheel is kept after a spin so the wheel does not jump; it is dropped
  // as soon as anything else changes the eligible list.
  const [frozen, setFrozen] = useState<{ list: Student[]; key: string } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<WheelEngine | null>(null);

  const present = cls.students.filter((x) => x.present);
  const eligible = useMemo(
    () =>
      cls.students.filter(
        (x) => x.present && !(s.settings.excludeWheel && cls.wheelExcl.includes(x.id)),
      ),
    [cls.students, cls.wheelExcl, s.settings.excludeWheel],
  );
  const keyOf = (list: Student[]) =>
    `${cls.id}:${list.map((x) => `${x.id}\u0000${x.name}`).join('|')}`;
  const eligibleKey = keyOf(eligible);
  const shown = frozen && frozen.key === eligibleKey ? frozen.list : eligible;

  // engine lifecycle
  useEffect(() => {
    const canvas = canvasRef.current;
    const pointer = pointerRef.current;
    if (!canvas || !pointer) return;
    const engine = new WheelEngine({
      canvas,
      pointer,
      onPointerName: setPointerName,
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

  const none = cls.students.length === 0;
  const emptyTitle = none ? t('wheel.noNames') : t('wheel.allCalled');
  const emptyHint = none ? t('wheel.noNamesHint') : t('wheel.allCalledHint');
  const shownNames = shown.map((x) => x.name).join('\u0000');
  useEffect(() => {
    engineRef.current?.setContent(shownNames ? shownNames.split('\u0000') : [], {
      title: emptyTitle,
      hint: emptyHint,
    });
  }, [shownNames, emptyTitle, emptyHint]);

  const spin = async () => {
    const engine = engineRef.current;
    if (!engine || engine.isSpinning || eligible.length === 0) return;
    const list = eligible;
    setFrozen({ list, key: eligibleKey });
    setWinner(null);
    setSpinning(true);
    const idx = await engine.spin({ sound: s.settings.sound, reducedMotion: false });
    const won = list[idx];
    setSpinning(false);
    if (!won) return;
    s.recordWinner(won.id);
    setWinner(won);
    // keep the wheel as it was; the winner disappears at the next spin
    const after = useStore.getState().activeClass();
    const eligibleAfter = after.students.filter(
      (x) =>
        x.present && !(useStore.getState().settings.excludeWheel && after.wheelExcl.includes(x.id)),
    );
    setFrozen({ list, key: keyOf(eligibleAfter) });
  };

  const winnerCalled = winner ? cls.wheelExcl.includes(winner.id) : false;
  const called = present.filter((x) => cls.wheelExcl.includes(x.id)).length;

  const addName = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const input = form.elements.namedItem('name') as HTMLInputElement;
    if (s.addStudent(input.value)) input.value = '';
  };

  return (
    <main className="mx-auto grid max-w-7xl gap-6 p-4 lg:grid-cols-[1fr_22rem]">
      <section className="flex flex-col items-center gap-4">
        <p className="text-muted" aria-live="polite">
          {t('wheel.pointer')}{' '}
          <strong className="text-ink">{pointerName ?? t('wheel.ready')}</strong>
          {' · '}
          {t('wheel.active')} {eligible.length} / {present.length}
        </p>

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
            onClick={spin}
            className="size-full cursor-pointer select-none"
          />
          <button
            type="button"
            onClick={spin}
            disabled={spinning || eligible.length === 0}
            className="absolute z-10 flex size-24 flex-col items-center justify-center rounded-full border-4 border-white bg-wheel-hub font-extrabold uppercase text-white shadow-card transition active:scale-95 disabled:opacity-60 sm:size-28"
          >
            <span className="text-xs text-accent">{t('wheel.center1')}</span>
            <span className="text-base">{t('wheel.center2')}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={spin}
          disabled={spinning || eligible.length === 0}
          className="w-full max-w-md rounded-card bg-accent px-6 py-4 text-xl font-extrabold text-white shadow-card disabled:opacity-50"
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
                className="rounded-button bg-accent px-4 py-2 font-bold text-white"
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
      </section>

      <aside className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold">{t('class.label')}</span>
          <select
            value={s.activeClassId}
            onChange={(e) => {
              s.setActiveClass(e.target.value);
              setWinner(null);
            }}
            className="rounded-button border border-field-border bg-bg px-2 py-1.5"
          >
            {s.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2 text-sm font-bold">
          <button
            type="button"
            onClick={() => setDlg('new')}
            className="rounded-button border border-field-border px-2.5 py-1"
          >
            {t('class.new')}
          </button>
          <button
            type="button"
            onClick={() => setDlg('rename')}
            className="rounded-button border border-field-border px-2.5 py-1"
          >
            {t('class.rename')}
          </button>
          <button
            type="button"
            disabled={s.classes.length <= 1}
            onClick={() => setDlg('delete')}
            className="rounded-button border border-field-border px-2.5 py-1 disabled:opacity-40"
          >
            {t('class.delete')}
          </button>
        </div>

        <h2 className="mt-2 text-lg font-extrabold">{t('side.title')}</h2>
        <div className="flex gap-2 text-sm font-bold">
          <button
            type="button"
            onClick={() => s.setAllPresent(true)}
            title={t('side.allPresentTitle')}
            className="rounded-button border border-field-border px-2.5 py-1"
          >
            {t('side.allPresent')}
          </button>
          <button
            type="button"
            onClick={() => s.setAllPresent(false)}
            title={t('side.allAbsentTitle')}
            className="rounded-button border border-field-border px-2.5 py-1"
          >
            {t('side.allAbsent')}
          </button>
        </div>

        <form onSubmit={addName}>
          <input
            name="name"
            maxLength={40}
            autoComplete="off"
            placeholder={t('side.addPlaceholder')}
            aria-label={t('side.addPlaceholder')}
            className="w-full rounded-button border border-field-border bg-bg px-3 py-2"
          />
        </form>

        {cls.students.length === 0 ? (
          <p className="text-muted">{t('side.empty')}</p>
        ) : (
          <ul className="flex max-h-[50vh] flex-col gap-1 overflow-y-auto">
            {cls.students.map((st) => (
              <li
                key={st.id}
                className="flex items-center gap-2 rounded-button px-1 py-1 hover:bg-bg"
              >
                <label className="flex flex-1 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={st.present}
                    onChange={(e) => s.setPresent(st.id, e.target.checked)}
                    className="size-5"
                  />
                  <span className={st.present ? '' : 'text-muted line-through'}>{st.name}</span>
                  {cls.wheelExcl.includes(st.id) && (
                    <span className="rounded-full bg-good px-2 text-xs font-bold text-white">
                      {t('badge.wheel')}
                    </span>
                  )}
                </label>
                <button
                  type="button"
                  onClick={() => s.removeStudent(st.id)}
                  title={t('side.remove')}
                  aria-label={`${t('side.remove')}: ${st.name}`}
                  className="px-2 text-muted hover:text-ink"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}

        <button
          type="button"
          onClick={() => setDlg('reimport')}
          className="rounded-button border border-field-border px-2.5 py-1 text-sm font-bold"
        >
          {t('data.reimport')}
        </button>
        <p className="text-sm text-muted">{t('data.privacy')}</p>
        <p className="text-sm font-bold text-good" aria-live="polite">
          {message}
        </p>
      </aside>

      {dlg === 'new' && (
        <Dialog
          open
          title={t('dlg.newClass')}
          field={{ value: newName, label: t('dlg.className') }}
          okLabel={t('dlg.add')}
          onClose={() => setDlg(null)}
          onSubmit={(v) => {
            s.addClass(v);
            setNewName('');
            setDlg(null);
          }}
        />
      )}
      {dlg === 'rename' && (
        <Dialog
          open
          title={t('dlg.renameClass')}
          field={{ value: cls.name, label: t('dlg.className') }}
          okLabel={t('dlg.save')}
          onClose={() => setDlg(null)}
          onSubmit={(v) => {
            s.renameClass(v);
            setDlg(null);
          }}
        />
      )}
      {dlg === 'delete' && (
        <Dialog
          open
          danger
          title={t('dlg.deleteClassTitle')}
          hint={t('dlg.deleteClass', { name: cls.name })}
          okLabel={t('dlg.delete')}
          onClose={() => setDlg(null)}
          onSubmit={() => {
            s.deleteActiveClass();
            setDlg(null);
          }}
        />
      )}
      {dlg === 'reimport' && (
        <Dialog
          open
          danger
          title={t('data.reimport')}
          hint={t('dlg.reimportHint')}
          okLabel={t('dlg.importBtn')}
          onClose={() => setDlg(null)}
          onSubmit={() => {
            setMessage(s.reimport() ? t('toast.reimported') : t('toast.reimportNone'));
            setWinner(null);
            setFrozen(null);
            setDlg(null);
          }}
        />
      )}
    </main>
  );
}
