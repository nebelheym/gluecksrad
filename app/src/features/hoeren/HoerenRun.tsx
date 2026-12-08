import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import {
  HOEREN_MINUTES,
  type HoerenItem,
  type HoerenSet,
  type HoerenTeil,
} from '../../content/hoeren';
import { useStore } from '../../data/store';
import { ItemView } from '../lesen/ItemView';
import { isCorrect, remainingMs, scoreSet, timeUp } from '../lesen/scoring';
import { requestPersistence } from '../questions/DataPanel';
import { attemptsFor, recordAttempt, wrongQuestionIds } from '../questions/log';
import { setLikeOf } from './setLike';
import { TrackPlayer } from './TrackPlayer';
import { Transcript } from './Transcript';

interface Props {
  set: HoerenSet;
  mode: 'ueben' | 'pruefung';
  teile: number[];
  only?: string[];
}

const mmss = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function HoerenRun({ set, mode, teile, only }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const deviceId = useStore((s) => s.deviceId);
  const numbers = useMemo(() => {
    const m = new Map<string, number>();
    let n = 0;
    for (const p of set.teile) for (const i of p.items) m.set(i.id, ++n);
    return m;
  }, [set]);
  const parts = useMemo(
    () =>
      set.teile
        .filter((p) => teile.includes(p.teil))
        .map((p) => ({ ...p, items: p.items.filter((i) => !only || only.includes(i.id)) }))
        .filter((p) => p.items.length > 0),
    [set, teile, only],
  );

  const [pos, setPos] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [played, setPlayed] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [wrong, setWrong] = useState<string[] | null>(null);
  const startedAt = useRef(Date.now());
  const [now, setNow] = useState(Date.now());
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const finishedRef = useRef(false);
  const like = useMemo(() => setLikeOf(set), [set]);

  const record = (id: string, answer: string, correct: boolean) =>
    recordAttempt(
      { setId: set.id, setVersion: set.version, questionId: id, answer, correct },
      deviceId,
    );

  const finish = (byTimer = false) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (mode === 'pruefung') {
      const a = answersRef.current;
      void (async () => {
        for (const p of parts)
          for (const i of p.items) await record(i.id, a[i.id] ?? '', isCorrect(i, a[i.id]));
        await requestPersistence();
        setWrong(wrongQuestionIds(like, await attemptsFor(like)));
      })();
    } else void attemptsFor(like).then((a) => setWrong(wrongQuestionIds(like, a)));
    setTimedOut(byTimer);
    setFinished(true);
  };

  // shared exam clock (LH-03)
  // biome-ignore lint/correctness/useExhaustiveDependencies: finish only reads refs and props
  useEffect(() => {
    if (mode !== 'pruefung' || finished) return;
    const iv = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (timeUp(startedAt.current, n, HOEREN_MINUTES)) finish(true);
    }, 500);
    return () => clearInterval(iv);
  }, [mode, finished]);

  const itemOf = (id: string): HoerenItem | undefined =>
    set.teile.flatMap((p) => p.items).find((i) => i.id === id);

  const answer = (id: string, a: string) => {
    if (finished) return;
    if (mode === 'ueben') {
      if (answers[id]) return;
      const item = itemOf(id);
      if (!item) return;
      setAnswers({ ...answers, [id]: a });
      void record(id, a, isCorrect(item, a)).then(() =>
        Object.keys(answers).length === 0 ? requestPersistence() : undefined,
      );
    } else setAnswers({ ...answers, [id]: a });
  };

  const back = (
    <p className="mb-2">
      <Link to={`/hoeren/${set.id}`} className="font-bold text-accent">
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

  const trackBlock = (p: HoerenTeil & { items: HoerenItem[] }, interactive: boolean) =>
    p.tracks
      .filter((tr) => p.items.some((i) => i.track === tr.id))
      .map((tr, ti) => {
        const items = p.items.filter((i) => i.track === tr.id);
        const done = items.every((i) => !!answers[i.id]);
        const showTranscript = interactive ? mode === 'ueben' && done : true;
        return (
          <section key={tr.id} className="mb-5" data-testid={`track-${tr.id}`}>
            <h3 className="mb-2 font-extrabold">
              {p.tracks.length > 1 ? t('hoeren.textN', { n: ti + 1 }) : t('hoeren.text')}
              {(mode === 'ueben' || !interactive) && (
                <span lang="de" dir="ltr" className="ms-2 font-normal text-muted">
                  {tr.title}
                </span>
              )}
            </h3>
            {interactive && (
              <div className="mb-2">
                <TrackPlayer
                  trackId={tr.id}
                  mode={mode}
                  used={played.includes(tr.id)}
                  onStart={() => setPlayed((x) => [...x, tr.id])}
                />
                {!tr.audioReviewed && (
                  <p className="mt-1 text-sm text-muted">{t('hoeren.audioUnreviewed')}</p>
                )}
              </div>
            )}
            <ol className="grid gap-3">
              {items.map((i) => (
                <ItemView
                  key={i.id}
                  item={i}
                  number={numbers.get(i.id) ?? 0}
                  adIds={p.statements?.map((s) => s.id) ?? []}
                  allowX={false}
                  answer={answers[i.id]}
                  onAnswer={(a) => answer(i.id, a)}
                  reveal={interactive ? mode === 'ueben' && !!answers[i.id] : true}
                  locked={interactive ? mode === 'ueben' && !!answers[i.id] : true}
                />
              ))}
            </ol>
            {showTranscript && (
              <div className="mt-2">
                <Transcript track={tr} />
              </div>
            )}
          </section>
        );
      });

  const statements = (p: HoerenTeil) =>
    p.statements ? (
      <ul
        lang="de"
        dir="ltr"
        className="mb-3 grid gap-1 rounded-card bg-surface p-3 text-start shadow-card"
      >
        {p.statements.map((s) => (
          <li key={s.id}>
            <b>{s.id})</b> {s.text}
          </li>
        ))}
      </ul>
    ) : null;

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
        <p className="mb-1 text-2xl font-bold" data-testid="score">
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
              onClick={() => navigate(`/hoeren/${set.id}/fehler`)}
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
            {statements(p)}
            {trackBlock(p, false)}
          </section>
        ))}
      </main>
    );
  }

  const part = parts[pos] ?? parts[0];
  if (!part) return null;
  const last = pos === parts.length - 1;
  const unanswered = parts.flatMap((p) => p.items).filter((i) => !answers[i.id]).length;
  const left = remainingMs(startedAt.current, now, HOEREN_MINUTES);

  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-6">
      {back}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold">
          {t('hoeren.set', { n: set.number })} · {t('lesen.part', { n: part.teil })}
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
      {mode === 'pruefung' && <p className="mb-2 text-sm text-muted">{t('hoeren.onceHint')}</p>}
      <p lang="de" dir="ltr" className="mb-3 text-start font-bold">
        {part.aufgabe}
      </p>
      {statements(part)}
      {trackBlock(part, true)}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {pos > 0 && mode === 'ueben' && (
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
