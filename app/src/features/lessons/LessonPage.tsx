/** LSN-03 / LSN-06: a lesson page (topics + lesson test) and the runner. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { Flinki, poseForAnswer, poseForScore } from '../../components/mascot/Flinki';
import { say, sayResult } from '../../components/mascot/say';
import { getLesson, type Lesson } from '../../content/lessons';
import { questionSets } from '../../content/questions';
import { useStore } from '../../data/store';
import { useSyncTick } from '../../data/sync/useSyncTick';
import type { Attempt } from '../../data/types';
import { confetti } from '../../lib/confetti';
import { NewAchievements } from '../progress/Achievements';
import { XP_PER_CORRECT } from '../progress/stats';
import { useDoneAtStart } from '../progress/useAchievements';
import { HomeScreenHint, requestPersistence } from '../questions/DataPanel';
import { db } from '../questions/db';
import { ExplanationBox } from '../questions/ExplanationBox';
import { recordAttempt } from '../questions/log';
import { ResumePrompt } from './ResumePrompt';
import { clearResume, loadResume, saveResume, topicRunKey } from './resume';
import { BuildStep, ChoiceStep, GapStep, MatchStep, type StepResult, TransformStep } from './Steps';
import {
  finalSteps,
  latestByRef,
  onlyWrong,
  type Progress,
  progressOf,
  type Step,
  starsOf,
  stepSize,
  topicSteps,
} from './session';

export const FINAL = 'test';
/** LSN-09: route part for "work on mistakes" over the whole lesson */
export const MISTAKES = 'mistakes';

function useAttempts(): Attempt[] {
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const tick = useSyncTick();
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload after sync brought answers
  useEffect(() => {
    void db.attempts.toArray().then(setAttempts);
  }, [tick]);
  return attempts;
}

export function useLessonProgress(lesson: Lesson, attempts: Attempt[]): Progress {
  return useMemo(() => {
    const latest = latestByRef(attempts);
    const steps = lesson.topics.flatMap((tp) => topicSteps(lesson, tp, questionSets));
    return progressOf(steps, latest);
  }, [lesson, attempts]);
}

function Bar({ p }: { p: Progress }) {
  return (
    <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-divider" aria-hidden="true">
      <div
        className="h-full rounded-full bg-good"
        style={{ width: `${p.total ? (p.correct / p.total) * 100 : 0}%` }}
      />
    </div>
  );
}

/** Card in the Üben list (LSN-03.1). */
export function LessonCard({ lesson, attempts }: { lesson: Lesson; attempts: Attempt[] }) {
  const { t } = useTranslation();
  const p = useLessonProgress(lesson, attempts);
  return (
    <li data-testid="lesson-card">
      <Link
        to={`/uben/l/${lesson.id}`}
        className="block press-soft rounded-[1.25rem] border-2 border-accent bg-surface p-4"
      >
        <span className="font-bold text-accent">
          {t('lsn.topics', { n: lesson.topics.length })}
        </span>
        <p lang="de" dir="ltr" className="text-start font-bold">
          {lesson.topics.map((tp) => tp.title).join(' · ')}
        </p>
        <p className="text-muted">
          {p.answered > 0
            ? t('uben.progress', { c: p.correct, n: p.total })
            : t('lsn.points', { n: p.total })}
        </p>
        <Bar p={p} />
      </Link>
    </li>
  );
}

export function LessonHome() {
  const { t } = useTranslation();
  const lesson = getLesson(useParams().lessonId);
  const attempts = useAttempts();
  const latest = useMemo(() => latestByRef(attempts), [attempts]);
  if (!lesson) return <Navigate to="/uben" replace />;
  const nWrong = (steps: Step[]) =>
    onlyWrong(steps, latest)
      .map(stepSize)
      .reduce((a, b) => a + b, 0);
  const lessonWrong = nWrong(lesson.topics.flatMap((tp) => topicSteps(lesson, tp, questionSets)));
  return (
    <main className="mx-auto max-w-2xl p-6">
      <p className="mb-2">
        <Link to="/uben" className="font-bold text-accent">
          ← {t('uben.back')}
        </Link>
      </p>
      <p className="font-bold text-accent">{t('levels.lesson', { n: lesson.lesson })}</p>
      <h1 lang="de" dir="ltr" className="mb-4 text-start text-3xl font-extrabold">
        {lesson.title}
      </h1>
      <Link
        to={`/uben/l/${lesson.id}/${FINAL}`}
        data-testid="lesson-test"
        className="press mb-6 flex items-center gap-3 rounded-2xl bg-accent p-4 text-white"
      >
        <Flinki pose="cheer" size={56} />
        <span>
          <span className="block text-xl font-black">{t('lsn.final')}</span>
          <span className="block">{t('lsn.finalHint')}</span>
        </span>
      </Link>
      {lessonWrong > 0 && (
        <Link
          to={`/uben/l/${lesson.id}/${MISTAKES}`}
          data-testid="lesson-mistakes"
          className="press-soft mb-6 block rounded-2xl border-2 border-accent px-4 py-3 text-center font-black text-accent"
        >
          {t('uben.mistakes', { n: lessonWrong })}
        </Link>
      )}
      <h2 className="mb-2 text-xl font-extrabold">{t('lsn.byTopic')}</h2>
      <ul className="grid gap-3">
        {lesson.topics.map((tp) => {
          const steps = topicSteps(lesson, tp, questionSets);
          const p = progressOf(steps, latest);
          const types = [...new Set(tp.exercises.map((e) => e.type))];
          const topicWrong = nWrong(steps);
          return (
            <li key={tp.id} data-testid="lesson-topic">
              <Link
                to={`/uben/l/${lesson.id}/${tp.id}`}
                className="block press-soft rounded-[1.25rem] border-2 border-field-border bg-surface p-4"
              >
                <h3 lang="de" dir="ltr" className="text-start text-xl font-bold">
                  {tp.title}
                </h3>
                <p className="text-sm text-muted">
                  {types.map((x) => t(`lsn.type.${x}`)).join(' · ')}
                </p>
                <p className="text-muted">
                  {p.answered > 0
                    ? t('uben.progress', { c: p.correct, n: p.total })
                    : t('lsn.points', { n: p.total })}
                </p>
                <Bar p={p} />
                <Stars n={starsOf(p)} label={t('lsn.stars', { n: starsOf(p) })} />
              </Link>
              {topicWrong > 0 && (
                <Link
                  to={`/uben/l/${lesson.id}/${tp.id}?mistakes=1`}
                  data-testid="topic-mistakes"
                  className="press-soft mt-2 block rounded-2xl border-2 border-accent px-4 py-2 text-center font-bold text-accent"
                >
                  {t('uben.mistakes', { n: topicWrong })}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}

function Stars({ n, label }: { n: number; label: string }) {
  return (
    <span
      className="mt-1 flex gap-0.5 text-xl"
      role="img"
      aria-label={label}
      data-testid="topic-stars"
    >
      {[1, 2, 3].map((i) => (
        <span key={i} className={i <= n ? 'text-[#f5b800]' : 'text-divider'}>
          ★
        </span>
      ))}
    </span>
  );
}

export function LessonRunRoute() {
  const { lessonId, part } = useParams();
  // a new topic is a new run (no state carried over from the previous one)
  return <LessonRunPart key={`${lessonId}/${part}`} lessonId={lessonId} part={part} />;
}

const all = (l: Lesson) => l.topics.flatMap((tp) => topicSteps(l, tp, questionSets));

function LessonRunPart({ lessonId, part }: { lessonId?: string; part?: string }) {
  const lesson = getLesson(lessonId);
  const [params] = useSearchParams();
  const mistakes = part === MISTAKES || params.get('mistakes') === '1';
  const [round, setRound] = useState<{ n: number; steps?: Step[] }>({ n: 0 });
  const [wrongSteps, setWrongSteps] = useState<Step[] | null>(null);
  const topic = lesson?.topics.find((tp) => tp.id === part);
  // LSN-09: the steps whose latest answer is wrong, read from the log
  useEffect(() => {
    if (!lesson || !mistakes) return;
    const base = topic ? topicSteps(lesson, topic, questionSets) : all(lesson);
    void db.attempts.toArray().then((a) => setWrongSteps(onlyWrong(base, latestByRef(a))));
  }, [lesson, topic, mistakes]);
  if (!lesson || (!topic && part !== FINAL && part !== MISTAKES))
    return <Navigate to="/uben" replace />;
  if (mistakes && wrongSteps === null) return null;
  if (mistakes && wrongSteps?.length === 0 && round.n === 0)
    return <Navigate to={`/uben/l/${lesson.id}`} replace />;
  const fresh = () =>
    topic
      ? topicSteps(lesson, topic, questionSets)
      : part === MISTAKES
        ? all(lesson)
        : finalSteps(lesson, questionSets);
  const first = mistakes && round.n === 0 ? (wrongSteps ?? []) : fresh();
  return (
    <LessonRun
      key={round.n}
      lesson={lesson}
      title={topic?.title ?? (part === MISTAKES ? lesson.title : undefined)}
      steps={round.steps ?? first}
      resumeKey={
        topic && !mistakes && !round.steps
          ? topicRunKey(lesson.id, lesson.version, topic.id)
          : undefined
      }
      fresh={fresh}
      onRestart={(steps) => setRound((r) => ({ n: r.n + 1, steps }))}
    />
  );
}

interface RunProps {
  lesson: Lesson;
  /** topic title; undefined = lesson test */
  title?: string;
  steps: Step[];
  /** LSN-08: where a full topic run is saved so it can be continued */
  resumeKey?: string;
  fresh: () => Step[];
  onRestart: (steps?: Step[]) => void;
}

function LessonRun({ lesson, title, steps: initial, resumeKey, fresh, onRestart }: RunProps) {
  const { t, i18n } = useTranslation();
  const deviceId = useStore((s) => s.deviceId);
  const doneAtStart = useDoneAtStart();
  const [steps] = useState(initial);
  const [idx, setIdx] = useState(0);
  const saved = useMemo(
    () => (resumeKey ? loadResume(resumeKey, initial.length) : null),
    [resumeKey, initial.length],
  );
  const [offer, setOffer] = useState(saved !== null);
  const [result, setResult] = useState<StepResult | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0); // correct steps in a row
  const [perTopic, setPerTopic] = useState<Record<string, { c: number; n: number }>>({});
  const [wrong, setWrong] = useState<Step[] | null>(null);
  const total = useMemo(() => steps.reduce((s, x) => s + stepSize(x), 0), [steps]);
  const done = idx >= steps.length;
  const step = steps[idx];
  const pending = useRef<Promise<unknown>>(Promise.resolve());

  // after the last step: mistakes according to the log, once every answer is written
  useEffect(() => {
    if (done)
      void pending.current
        .then(() => db.attempts.toArray())
        .then((a) => setWrong(onlyWrong(steps, latestByRef(a))));
  }, [done, steps]);

  useEffect(() => {
    if (done && total > 0 && score * 2 >= total) confetti(useStore.getState().settings.fullMotion);
  }, [done, total, score]);

  const onResult = (r: StepResult) => {
    if (!step || result) return;
    setResult(r);
    const c = r.rows.filter((x) => x.correct).length;
    setScore((s) => s + c);
    if (resumeKey) saveResume(resumeKey, { idx: idx + 1, score: score + c, n: steps.length });
    setCombo((k) => (r.verdict === 'wrong' ? 0 : k + 1));
    setPerTopic((m) => {
      const o = m[step.topicId] ?? { c: 0, n: 0 };
      return { ...m, [step.topicId]: { c: o.c + c, n: o.n + r.rows.length } };
    });
    const writes = Promise.all(
      r.rows.map((row) =>
        recordAttempt(
          {
            ...row.ref,
            answer: row.answer,
            correct: row.correct,
            lessonId: lesson.id,
            topicId: step.topicId,
            exType: step.exercise.type,
          },
          deviceId,
        ),
      ),
    );
    pending.current = Promise.all([pending.current, writes]);
    void writes.then(() => (idx === 0 ? requestPersistence() : undefined));
  };

  const back = (
    <p className="mb-2">
      <Link to={`/uben/l/${lesson.id}`} className="font-bold text-accent">
        ← {t('lsn.backToLesson')}
      </Link>
    </p>
  );
  const heading = title ?? t('lsn.final');

  if (offer && saved)
    return (
      <main className="mx-auto max-w-2xl p-6">
        {back}
        <ResumePrompt
          point={saved}
          onContinue={() => {
            setIdx(saved.idx);
            setScore(saved.score);
            setOffer(false);
          }}
          onRestart={() => {
            if (resumeKey) clearResume(resumeKey);
            setOffer(false);
          }}
        />
      </main>
    );

  if (done || !step) {
    const mistakes = wrong ?? [];
    const nWrong = mistakes.reduce((s, x) => s + stepSize(x), 0);
    return (
      <main className="mx-auto max-w-2xl p-6">
        {back}
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="pop-in">
            <Flinki pose={poseForScore(score, total)} size={128} />
          </div>
          <h1 className="text-3xl font-extrabold">{t('uben.result')}</h1>
          <p className="font-bold text-muted" data-testid="fox-line">
            {sayResult(t, score, total)}
          </p>
          <p className="mb-2 text-2xl font-bold" data-testid="score">
            {t('uben.score', { c: score, n: total })}
          </p>
          {score > 0 && (
            <p
              className="pop-in rounded-full bg-accent-soft px-4 py-1 text-xl font-black text-accent"
              data-testid="xp-gain"
            >
              +{new Intl.NumberFormat(i18n.language).format(score * XP_PER_CORRECT)} XP
            </p>
          )}
        </div>
        {!title && (
          <ul className="mt-4 grid gap-2" data-testid="per-topic">
            {lesson.topics
              .filter((tp) => perTopic[tp.id])
              .map((tp) => (
                <li
                  key={tp.id}
                  className="flex justify-between gap-3 rounded-card bg-surface p-3 shadow-card"
                >
                  <span lang="de" dir="ltr" className="font-bold">
                    {tp.title}
                  </span>
                  <span>
                    {t('uben.score', { c: perTopic[tp.id]?.c ?? 0, n: perTopic[tp.id]?.n ?? 0 })}
                  </span>
                </li>
              ))}
          </ul>
        )}
        {wrong && <NewAchievements before={doneAtStart} />}
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          {nWrong > 0 ? (
            <button
              type="button"
              className="press rounded-2xl bg-accent px-5 py-3 font-black text-white"
              onClick={() => onRestart(mistakes)}
            >
              {t('uben.repeat', { n: nWrong })}
            </button>
          ) : (
            wrong && <p className="font-bold text-good">{t('uben.noMistakes')}</p>
          )}
          <button
            type="button"
            className="press-soft rounded-2xl border-2 border-field-border bg-surface px-5 py-3 font-black"
            onClick={() => onRestart(fresh())}
          >
            {t('lsn.again')}
          </button>
        </div>
        <div className="mt-6">
          <HomeScreenHint />
        </div>
      </main>
    );
  }

  const ex = step.exercise;
  const explained = step.kind === 'match' ? null : step.item;
  const progressNow = idx + (result ? 1 : 0);
  return (
    <main className="mx-auto max-w-2xl p-6">
      {back}
      <div
        className="mb-3 h-3.5 overflow-hidden rounded-full bg-divider"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={progressNow}
        aria-label={t('uben.question', { i: idx + 1, n: steps.length })}
      >
        <div
          className="shine h-full rounded-full bg-gradient-to-r from-[#f5b800] to-accent-2 transition-[width] duration-300"
          style={{ width: `${(progressNow / steps.length) * 100}%` }}
        />
      </div>
      <p className="mb-1 text-muted">
        <span lang="de" dir="ltr">
          {heading}
        </span>{' '}
        · {t('uben.question', { i: idx + 1, n: steps.length })}
      </p>
      <section className="mb-4 rounded-card bg-surface p-3 shadow-card" data-testid="instruction">
        <p className="text-sm font-bold uppercase text-muted">{t(`lsn.type.${ex.type}`)}</p>
        <p lang="de" dir="ltr" className="text-start text-lg font-black">
          {ex.instruction}
        </p>
        {ex.example && (
          <p lang="de" dir="ltr" className="text-start text-muted italic" data-testid="example">
            {ex.example.split(/_([^_]+)_/).map((part, i) =>
              // odd parts are the solution in the example: `Regen_s_`
              i % 2 ? (
                // biome-ignore lint/suspicious/noArrayIndexKey: static parts
                <b key={i} className="text-good not-italic">
                  {part}
                </b>
              ) : (
                part
              ),
            )}
          </p>
        )}
      </section>
      {step.kind === 'choice' && (
        <ChoiceStep key={idx} step={step} result={result} onResult={onResult} />
      )}
      {(step.kind === 'gap_bank' || step.kind === 'gap_free') && (
        <GapStep key={idx} step={step} result={result} onResult={onResult} />
      )}
      {step.kind === 'transform' && (
        <TransformStep key={idx} step={step} result={result} onResult={onResult} />
      )}
      {step.kind === 'build' && (
        <BuildStep key={idx} step={step} result={result} onResult={onResult} />
      )}
      {step.kind === 'match' && (
        <MatchStep key={idx} step={step} result={result} onResult={onResult} />
      )}
      {result && (
        <section className="mt-4 flex flex-col gap-3" aria-live="polite">
          <div className="flex items-center gap-3">
            <div className="pop-in">
              <Flinki
                pose={poseForAnswer(result.verdict !== 'wrong', combo)}
                size={result.verdict === 'wrong' ? 80 : 64}
              />
            </div>
            <p
              className={`text-xl font-extrabold ${result.verdict === 'wrong' ? 'text-again' : 'text-good'}`}
              data-testid="verdict"
            >
              {result.verdict === 'wrong' ? t('uben.wrong') : t('uben.correct')}
            </p>
          </div>
          <p className="font-bold" data-testid="fox-line">
            {result.verdict === 'wrong' ? `↓ ${say(t, 'teach', idx)}` : say(t, 'yes', idx)}
          </p>
          {result.verdict !== 'wrong' && combo >= 3 && (
            <p className="pop-in w-fit rounded-full bg-accent-soft px-3 py-1 font-black text-accent">
              🔥 {t('mascot.say.combo', { n: combo })}
            </p>
          )}
          {result.verdict === 'spelling' && (
            <p data-testid="spelling">
              {t('lsn.spelling')}{' '}
              <b lang="de" dir="ltr">
                {result.solution}
              </b>
            </p>
          )}
          {result.verdict === 'wrong' && result.solution && step.kind !== 'choice' && (
            <p>
              {t('uben.correctIs')}{' '}
              <b lang="de" dir="ltr" data-testid="solution">
                {result.solution}
              </b>
            </p>
          )}
          {explained && <ExplanationBox q={explained} />}
          <button
            type="button"
            className="press w-full rounded-2xl bg-accent px-5 py-3.5 text-lg font-black text-white sm:w-auto sm:self-start"
            data-testid="next"
            onClick={() => {
              setResult(null);
              setIdx((i) => i + 1);
            }}
          >
            {idx + 1 === steps.length ? t('uben.finish') : t('uben.next')}
          </button>
        </section>
      )}
    </main>
  );
}
