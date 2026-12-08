import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { GlossProvider } from '../../components/Gloss';
import { LESEN_MINUTES, type LesenSet } from '../../content/lesen';
import { useStore } from '../../data/store';
import { requestPersistence } from '../questions/DataPanel';
import { attemptsFor, recordAttempt, wrongQuestionIds } from '../questions/log';
import { ItemView } from './ItemView';
import { Material } from './Material';
import { asSetLike, isCorrect, numberedItems, remainingMs, scoreSet, timeUp } from './scoring';

interface Props {
  set: LesenSet;
  mode: 'ueben' | 'pruefung';
  /** parts to take (1–5) */
  teile: number[];
  /** a "repeat mistakes" round: only these items */
  only?: string[];
}

const mmss = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function LesenRun({ set, mode, teile, only }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const deviceId = useStore((s) => s.deviceId);
  const all = useMemo(() => numberedItems(set), [set]);
  const numberOf = (id: string) => all.find((x) => x.item.id === id)?.number ?? 0;
  const parts = useMemo(
    () =>
      set.teile
        .filter((p) => teile.includes(p.teil))
        .map((p) => ({ ...p, items: p.items.filter((i) => !only || only.includes(i.id)) }))
        .filter((p) => p.items.length > 0),
    [set, teile, only],
  );

  const [pos, setPos] = useState(0);
  const [view, setView] = useState<'text' | 'tasks'>('tasks');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [finished, setFinished] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [wrong, setWrong] = useState<string[] | null>(null);
  const startedAt = useRef(Date.now());
  const [now, setNow] = useState(Date.now());
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const finishedRef = useRef(false);

  const record = (id: string, answer: string, correct: boolean) =>
    recordAttempt(
      { setId: set.id, setVersion: set.version, questionId: id, answer, correct },
      deviceId,
    );

  const finish = (byTimer = false) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (mode === 'pruefung') {
      // the exam writes everything at the end; empty answers count as wrong
      const a = answersRef.current;
      void (async () => {
        for (const p of parts)
          for (const i of p.items) await record(i.id, a[i.id] ?? '', isCorrect(i, a[i.id]));
        await requestPersistence();
        setWrong(wrongQuestionIds(asSetLike(set), await attemptsFor(asSetLike(set))));
      })();
    } else {
      void attemptsFor(asSetLike(set)).then((a) => setWrong(wrongQuestionIds(asSetLike(set), a)));
    }
    setTimedOut(byTimer);
    setFinished(true);
  };

  // exam clock (LH-01): when the time is up the answers are saved and the result is shown
  // biome-ignore lint/correctness/useExhaustiveDependencies: finish only reads refs and props
  useEffect(() => {
    if (mode !== 'pruefung' || finished) return;
    const iv = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (timeUp(startedAt.current, n, LESEN_MINUTES)) finish(true);
    }, 500);
    return () => clearInterval(iv);
  }, [mode, finished]);

  const answer = (id: string, a: string) => {
    if (finished) return;
    if (mode === 'ueben') {
      if (answers[id]) return;
      const item = all.find((x) => x.item.id === id)?.item;
      if (!item) return;
      setAnswers({ ...answers, [id]: a });
      void record(id, a, isCorrect(item, a)).then(() =>
        Object.keys(answers).length === 0 ? requestPersistence() : undefined,
      );
    } else setAnswers({ ...answers, [id]: a });
  };

  const back = (
    <p className="mb-2">
      <Link to={`/lesen/${set.id}`} className="font-bold text-accent">
        ← {t('lesen.back')}
      </Link>
    </p>
  );

  if (parts.length === 0)
    return (
      <main className="mx-auto max-w-3xl p-6">
        {back}
        <p>{t('lesen.noItems')}</p>
      </main>
    );

  if (finished) {
    const score = scoreSet(set, answers, teile, only);
    const mistakes = wrong ?? [];
    const shown = parts.map((p) => ({
      ...p,
      items: mode === 'ueben' ? p.items.filter((i) => !isCorrect(i, answers[i.id])) : p.items,
    }));
    return (
      <main className="mx-auto max-w-3xl p-6">
        {back}
        <h1 className="mb-2 text-3xl font-extrabold">{t('lesen.result')}</h1>
        {timedOut && (
          <p role="status" className="mb-2 font-bold text-again">
            {t('lesen.timeUp')}
          </p>
        )}
        <p className="mb-3 text-2xl font-bold" data-testid="score">
          {t('lesen.total')}: {t('lesen.points', { c: score.correct, n: score.total })}
        </p>
        <p className="mb-3 text-sm text-muted">{t('dtz.disclaimer')}</p>
        <ul className="mb-4 grid gap-1">
          {score.parts.map((p) => (
            <li key={p.teil} className="flex justify-between rounded-button bg-surface px-3 py-2">
              <span>{t('lesen.part', { n: p.teil })}</span>
              <b data-testid={`part-score-${p.teil}`}>
                {t('lesen.points', { c: p.correct, n: p.total })}
              </b>
            </li>
          ))}
        </ul>
        <div className="mb-4 flex flex-wrap gap-2">
          {mistakes.length > 0 ? (
            <button
              type="button"
              className="press rounded-2xl bg-accent px-4 py-3 font-black text-white"
              onClick={() => navigate(`/lesen/${set.id}/fehler`)}
            >
              {t('lesen.repeat', { n: mistakes.length })}
            </button>
          ) : (
            wrong && <p className="font-bold text-good">{t('lesen.noMistakes')}</p>
          )}
          <button
            type="button"
            className="rounded-button border border-field-border bg-surface px-4 py-3 font-bold"
            onClick={() => navigate(0)}
          >
            {t('lesen.again')}
          </button>
        </div>
        {shown.map((p) => (
          <section key={p.teil} className="mb-4">
            <h2 className="mb-2 text-xl font-extrabold">{t('lesen.part', { n: p.teil })}</h2>
            <ol className="grid gap-3">
              {p.items.map((i) => (
                <ItemView
                  key={i.id}
                  item={i}
                  number={numberOf(i.id)}
                  adIds={p.material.kind === 'anzeigen' ? p.material.ads.map((a) => a.id) : []}
                  answer={answers[i.id]}
                  onAnswer={() => undefined}
                  reveal
                  locked
                />
              ))}
            </ol>
          </section>
        ))}
      </main>
    );
  }

  const part = parts[pos] ?? parts[0];
  if (!part) return null;
  const last = pos === parts.length - 1;
  const gapNumbers = Object.fromEntries(
    part.items.filter((i) => i.gap).map((i) => [i.gap as number, numberOf(i.id)]),
  );
  const adIds = part.material.kind === 'anzeigen' ? part.material.ads.map((a) => a.id) : [];
  const unanswered = parts.flatMap((p) => p.items).filter((i) => !answers[i.id]).length;
  const left = remainingMs(startedAt.current, now, LESEN_MINUTES);
  const seg = (v: 'text' | 'tasks', label: string) => (
    <button
      type="button"
      aria-pressed={view === v}
      onClick={() => setView(v)}
      className={`flex-1 rounded-button px-3 py-2 font-bold ${view === v ? 'bg-accent text-white' : 'bg-surface'}`}
    >
      {label}
    </button>
  );

  return (
    <main className="mx-auto max-w-6xl p-4 sm:p-6">
      {back}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold">
          {t('lesen.set', { n: set.number })} · {t('lesen.part', { n: part.teil })}
        </h1>
        {mode === 'pruefung' && (
          <p
            dir="ltr"
            data-testid="exam-timer"
            title={t('lesen.timeLeft')}
            className={`rounded-button px-3 py-1 text-xl font-extrabold tabular-nums ${left < 5 * 60_000 ? 'bg-again-bg text-again' : 'bg-surface'}`}
          >
            ⏱ {mmss(left)}
          </p>
        )}
      </div>
      {!set.reviewed && <p className="mb-2 text-sm text-muted">{t('lesen.unreviewed')}</p>}
      <p lang="de" dir="ltr" className="mb-3 text-start font-bold">
        {part.aufgabe}
      </p>
      <div className="mb-3 flex gap-2 lg:hidden">
        {seg('text', t('lesen.text'))}
        {seg('tasks', t('lesen.tasks'))}
      </div>
      <GlossProvider value={mode !== 'pruefung'}>
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <div className={`${view === 'text' ? '' : 'hidden'} lg:sticky lg:top-2 lg:block`}>
            <Material material={part.material} gapNumbers={gapNumbers} />
          </div>
          <div className={`${view === 'tasks' ? '' : 'hidden'} lg:block`}>
            <ol className="grid gap-3">
              {part.items.map((i) => (
                <ItemView
                  key={i.id}
                  item={i}
                  number={numberOf(i.id)}
                  adIds={adIds}
                  answer={answers[i.id]}
                  onAnswer={(a) => answer(i.id, a)}
                  reveal={mode === 'ueben' && !!answers[i.id]}
                  locked={mode === 'ueben' && !!answers[i.id]}
                />
              ))}
            </ol>
          </div>
        </div>
      </GlossProvider>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {pos > 0 && (
          <button
            type="button"
            onClick={() => setPos(pos - 1)}
            className="rounded-button border border-field-border bg-surface px-4 py-3 font-bold"
          >
            ← {t('lesen.prev', { n: parts[pos - 1]?.teil })}
          </button>
        )}
        {!last ? (
          <button
            type="button"
            data-testid="next-part"
            onClick={() => {
              setPos(pos + 1);
              setView('tasks');
              window.scrollTo(0, 0);
            }}
            className="press rounded-2xl bg-accent px-4 py-3 font-black text-white"
          >
            {t('lesen.next', { n: parts[pos + 1]?.teil })} →
          </button>
        ) : (
          <button
            type="button"
            data-testid="finish"
            onClick={() => finish()}
            className="press rounded-2xl bg-accent px-4 py-3 font-black text-white"
          >
            {mode === 'pruefung' ? t('lesen.submit') : t('lesen.finish')}
          </button>
        )}
        {mode === 'pruefung' && last && unanswered > 0 && (
          <span className="text-sm text-muted">{t('lesen.unanswered', { n: unanswered })}</span>
        )}
      </div>
    </main>
  );
}
