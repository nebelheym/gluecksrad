import { Fragment, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { QuestionSet } from '../../content/questions';
import { useStore } from '../../data/store';
import { HomeScreenHint, requestPersistence } from './DataPanel';
import { pickExplanation, splitGerman } from './explain';
import { attemptsFor, recordAttempt, wrongQuestionIds } from './log';
import { buildSession, correctPosition, judge } from './session';

interface Props {
  set: QuestionSet;
  /** question ids for a "repeat mistakes" round */
  only?: string[];
  onRestart: (only?: string[]) => void;
}

export function Runner({ set, only, onRestart }: Props) {
  const { t, i18n } = useTranslation();
  const deviceId = useStore((s) => s.deviceId);
  const items = useMemo(() => buildSession(set, only), [set, only]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [wrong, setWrong] = useState<string[] | null>(null);
  const done = idx >= items.length;
  const item = items[idx];

  // After the last question: which questions are wrong according to the log (QST-07.4)
  useEffect(() => {
    if (done) void attemptsFor(set).then((a) => setWrong(wrongQuestionIds(set, a)));
  }, [done, set]);

  const answer = (pos: number) => {
    if (!item || picked !== null) return;
    const j = judge(item, pos);
    setPicked(pos);
    if (j.correct) setScore((s) => s + 1);
    void recordAttempt(
      { setId: set.id, setVersion: set.version, questionId: item.question.id, ...j },
      deviceId,
    ).then(() => (idx === 0 ? requestPersistence() : undefined));
  };

  const head = (
    <p className="mb-2">
      <Link to="/uben" className="font-bold text-accent">
        ← {t('uben.back')}
      </Link>
    </p>
  );

  if (done || !item) {
    const mistakes = wrong ?? [];
    return (
      <main className="mx-auto max-w-2xl p-6">
        {head}
        <h1 className="mb-2 text-3xl font-extrabold">{t('uben.result')}</h1>
        <p className="mb-4 text-2xl font-bold" data-testid="score">
          {t('uben.score', { c: score, n: items.length })}
        </p>
        <div className="flex flex-wrap gap-2">
          {mistakes.length > 0 ? (
            <button
              type="button"
              className="rounded-button bg-accent px-4 py-3 font-bold text-white"
              onClick={() => onRestart(mistakes)}
            >
              {t('uben.repeat', { n: mistakes.length })}
            </button>
          ) : (
            wrong && <p className="font-bold text-good">{t('uben.noMistakes')}</p>
          )}
          <button
            type="button"
            className="rounded-button border border-field-border bg-surface px-4 py-3 font-bold"
            onClick={() => onRestart()}
          >
            {t('uben.again')}
          </button>
        </div>
        <div className="mt-6">
          <HomeScreenHint />
        </div>
      </main>
    );
  }

  const q = item.question;
  const ex = picked !== null ? pickExplanation(q, i18n.language) : null;
  const right = correctPosition(item);
  const wasRight = picked === right;

  return (
    <main className="mx-auto max-w-2xl p-6">
      {head}
      <p className="mb-1 text-muted">
        {set.level} #{set.number} · {t('uben.question', { i: idx + 1, n: items.length })}
      </p>
      <h1
        lang="de"
        dir="ltr"
        className="mb-4 text-start text-2xl font-extrabold"
        data-testid="qtext"
      >
        {q.text}
      </h1>
      <div className="grid gap-2" lang="de" dir="ltr">
        {item.order.map((orig, pos) => {
          const state =
            picked === null
              ? 'border-field-border bg-surface'
              : pos === right
                ? 'border-good bg-good-bg'
                : pos === picked
                  ? 'border-again bg-again-bg'
                  : 'border-field-border bg-surface opacity-60';
          return (
            <button
              key={orig}
              type="button"
              disabled={picked !== null}
              onClick={() => answer(pos)}
              data-testid={`opt-${pos}`}
              className={`rounded-button border-2 px-4 py-3 text-start text-lg font-bold ${state}`}
            >
              {q.answers[orig]}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <section className="mt-4 flex flex-col gap-3" aria-live="polite">
          <p
            className={`text-xl font-extrabold ${wasRight ? 'text-good' : 'text-again'}`}
            data-testid="verdict"
          >
            {wasRight ? t('uben.correct') : t('uben.wrong')}
          </p>
          {!wasRight && (
            <p>
              {t('uben.correctIs')}{' '}
              <b lang="de" dir="ltr">
                {q.answers[q.correct - 1]}
              </b>
            </p>
          )}
          {ex && (
            <div className="rounded-card bg-surface p-4 shadow-card" data-testid="explanation">
              <h2 className="mb-1 text-sm font-bold uppercase text-muted">
                {t('uben.explanation')}
              </h2>
              <p
                lang={ex.lang}
                dir={ex.lang === 'ar' ? 'rtl' : 'ltr'}
                className="text-start text-lg"
              >
                {ex.lang === 'de'
                  ? ex.text
                  : splitGerman(ex.text).map((s, i) =>
                      s.german ? (
                        // biome-ignore lint/suspicious/noArrayIndexKey: static segments
                        <span key={i} lang="de" dir="ltr">
                          {s.text}
                        </span>
                      ) : (
                        // biome-ignore lint/suspicious/noArrayIndexKey: static segments
                        <Fragment key={i}>{s.text}</Fragment>
                      ),
                    )}
              </p>
              {ex.fallback && <p className="mt-2 text-sm text-muted">{t('uben.fallback')}</p>}
              {ex.unverified && (
                <p className="mt-2 text-sm text-muted" data-testid="unverified">
                  {t('uben.unverified')}
                </p>
              )}
            </div>
          )}
          <button
            type="button"
            className="self-start rounded-button bg-accent px-5 py-3 font-bold text-white"
            data-testid="next"
            onClick={() => {
              setPicked(null);
              setIdx((i) => i + 1);
            }}
          >
            {idx + 1 === items.length ? t('uben.finish') : t('uben.next')}
          </button>
        </section>
      )}
    </main>
  );
}
