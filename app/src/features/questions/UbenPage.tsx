import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import type { QuestionSet } from '../../content/questions';
import { fileNameFor, getVocab, sectionFor, toBuffelCsv } from '../../content/vocab';
import { useSyncTick } from '../../data/sync/useSyncTick';
import type { Attempt } from '../../data/types';
import { DEFAULT_LEVEL, getLevel, type LevelId, levels, type Topic } from '../../levels';
import { prefs } from '../../lib/prefs';
import { LessonCard } from '../lessons/LessonPage';
import { setRunKey } from '../lessons/resume';
import { DataPanel } from './DataPanel';
import { db } from './db';
import { latest, topicsFor } from './hub';
import { attemptsFor, summarize, wrongQuestionIds } from './log';
import { Runner } from './Runner';
import { SyncPanel } from './SyncPanel';

const BUFFEL_URL = 'https://buffel.pages.dev/';

/** "Learn the words in Büffel": downloads the topic's word list as Büffel import CSV (IMP-01), then opens Büffel. */
function VocabButton({ level, topic }: { level: LevelId; topic: Topic }) {
  const { t } = useTranslation();
  const words = getVocab(level, topic.id);
  if (words.length === 0) return null;
  const label = getLevel(level)?.label ?? level;
  const section = sectionFor(label, topic);
  const download = () => {
    const csv = toBuffelCsv(words, section, `Flinki ${label}`);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileNameFor(level, topic.id);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <details
      data-testid="vocab"
      className="mt-2 rounded-card border-2 border-field-border bg-surface p-3"
    >
      <summary className="cursor-pointer font-bold text-accent">
        🦬 {t('vocab.button')} · {t('vocab.count', { n: words.length })}
      </summary>
      <div className="mt-3 grid gap-2">
        <button
          type="button"
          data-testid="vocab-download"
          onClick={download}
          className="press-soft rounded-full bg-accent px-4 py-2 text-start font-bold text-white"
        >
          {t('vocab.download')}
        </button>
        <a
          href={BUFFEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="press-soft rounded-full border-2 border-accent px-4 py-2 font-bold text-accent"
        >
          {t('vocab.open')}
        </a>
        <p className="text-sm text-muted">{t('vocab.howto')}</p>
      </div>
    </details>
  );
}

function SetLink({ s, attempts }: { s: QuestionSet; attempts: Attempt[] }) {
  const { t } = useTranslation();
  const sum = summarize(s, attempts);
  const nWrong = wrongQuestionIds(s, attempts).length;
  return (
    <li data-testid="set-card">
      <Link
        to={`/uben/${s.id}`}
        className="block press-soft rounded-[1.25rem] border-2 border-field-border bg-surface p-4"
      >
        <span className="font-bold text-accent">
          {s.level} #{s.number}
        </span>
        <h3 lang="de" dir="ltr" className="text-start text-xl font-bold">
          {s.title}
        </h3>
        <p className="text-muted">
          {t('uben.count', { n: s.questions.length })}
          {' · '}
          {sum.answered > 0
            ? t('uben.progress', { c: sum.correct, n: sum.total })
            : t('uben.notStarted')}
        </p>
      </Link>
      {nWrong > 0 && (
        <Link
          to={`/uben/${s.id}?mistakes=1`}
          data-testid="set-mistakes"
          className="press-soft mt-2 block rounded-2xl border-2 border-accent px-4 py-2 text-center font-bold text-accent"
        >
          {t('uben.mistakes', { n: nWrong })}
        </Link>
      )}
    </li>
  );
}

export function UbenHub() {
  const { t } = useTranslation();
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [levelId, setLevelId] = useState<LevelId>(
    () => getLevel(prefs.getLevel() ?? '')?.id ?? DEFAULT_LEVEL,
  );
  const tick = useSyncTick();
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload after sync brought answers
  useEffect(() => {
    void db.attempts.toArray().then(setAttempts);
  }, [tick]);
  const level = getLevel(levelId);
  const { rows, rest } = topicsFor(levelId, latest());
  const pick = (id: LevelId) => {
    setLevelId(id);
    prefs.setLevel(id);
  };
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="mb-2 text-3xl font-extrabold">{t('uben.title')}</h1>
      <p className="mb-4 text-muted">{t('uben.pick')}</p>
      <nav aria-label={t('levels.pick')} className="mb-4 flex flex-wrap gap-2">
        {levels.map((l) => (
          <button
            key={l.id}
            type="button"
            data-testid={`level-${l.id}`}
            aria-pressed={l.id === levelId}
            onClick={() => pick(l.id)}
            className={`press-soft rounded-full border-2 px-4 py-2 font-bold ${
              l.id === levelId
                ? 'border-accent bg-accent text-white'
                : 'border-field-border bg-surface'
            }`}
          >
            {l.label}
          </button>
        ))}
      </nav>
      <p className="mb-4 text-muted">
        {level?.kind === 'exam' ? t('levels.exam') : t('levels.course')}
        {level?.provisional ? ` · ${t('levels.provisional')}` : ''}
      </p>
      <div className="grid gap-5">
        {rows.map(({ topic, lesson, sets }) => (
          <section key={topic.id} data-testid="topic" aria-labelledby={`tp-${topic.id}`}>
            <h2
              id={`tp-${topic.id}`}
              lang="de"
              dir="ltr"
              className="text-start text-xl font-extrabold"
            >
              {topic.title}
            </h2>
            {topic.hint && (
              <p lang="de" dir="ltr" className="text-start text-sm text-muted">
                {topic.hint}
              </p>
            )}
            {lesson || sets.length > 0 ? (
              <ul className="mt-2 grid gap-3">
                {lesson && <LessonCard lesson={lesson} attempts={attempts} />}
                {sets.map((s) => (
                  <SetLink key={s.id} s={s} attempts={attempts} />
                ))}
              </ul>
            ) : (
              <p
                data-testid="topic-soon"
                className="mt-2 rounded-card border-2 border-dashed border-field-border p-3 text-muted"
              >
                {t('home.soon')}
              </p>
            )}
            <VocabButton level={levelId} topic={topic} />
          </section>
        ))}
        {rest.length > 0 && (
          <section data-testid="topic" aria-labelledby="tp-other">
            <h2 id="tp-other" className="text-xl font-extrabold">
              {t('levels.other')}
            </h2>
            <ul className="mt-2 grid gap-3">
              {rest.map((s) => (
                <SetLink key={s.id} s={s} attempts={attempts} />
              ))}
            </ul>
          </section>
        )}
      </div>
      <SyncPanel />
      <DataPanel />
    </main>
  );
}

export function UbenSet() {
  const { setId } = useParams();
  const set = latest().find((s) => s.id === setId);
  const mistakes = useSearchParams()[0].get('mistakes') === '1';
  const [round, setRound] = useState<{ n: number; only?: string[] }>({ n: 0 });
  const [wrong, setWrong] = useState<string[] | null>(null);
  // LSN-09: questions whose latest answer is wrong, read from the log
  useEffect(() => {
    if (set && mistakes) void attemptsFor(set).then((a) => setWrong(wrongQuestionIds(set, a)));
  }, [set, mistakes]);
  if (!set) return <Navigate to="/uben" replace />;
  if (mistakes && wrong === null) return null;
  if (mistakes && wrong?.length === 0 && round.n === 0) return <Navigate to="/uben" replace />;
  const only = round.n > 0 ? round.only : mistakes ? (wrong ?? undefined) : undefined;
  return (
    <Runner
      key={round.n}
      set={set}
      only={only}
      resumeKey={only || mistakes ? undefined : setRunKey(set.id, set.version)}
      onRestart={(o) => setRound((r) => ({ n: r.n + 1, only: o }))}
    />
  );
}
