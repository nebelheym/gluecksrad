import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams } from 'react-router-dom';
import { type QuestionSet, questionSets } from '../../content/questions';
import { useSyncTick } from '../../data/sync/useSyncTick';
import type { Attempt } from '../../data/types';
import { DEFAULT_LEVEL, FALLBACK_LEVEL, getLevel, type LevelId, levels } from '../../levels';
import { prefs } from '../../lib/prefs';
import { DataPanel } from './DataPanel';
import { db } from './db';
import { summarize } from './log';
import { Runner } from './Runner';
import { SyncPanel } from './SyncPanel';

/** Latest version of every set (older versions stay for old Blooket reports, QST-06). */
const latest = (): QuestionSet[] =>
  questionSets.filter((s) => !questionSets.some((o) => o.id === s.id && o.version > s.version));

/** Sets of a level per topic; sets that no topic lists yet go to "other" of the fallback level. */
function topicsFor(levelId: LevelId, sets: QuestionSet[]) {
  const listed = new Set(levels.flatMap((l) => l.topics.flatMap((x) => x.sets)));
  const level = getLevel(levelId);
  const rows = (level?.topics ?? []).map((tp) => ({
    topic: tp,
    sets: tp.sets.map((id) => sets.find((s) => s.id === id)).filter((s): s is QuestionSet => !!s),
  }));
  const rest = levelId === FALLBACK_LEVEL ? sets.filter((s) => !listed.has(s.id)) : [];
  return { rows, rest };
}

function SetLink({ s, attempts }: { s: QuestionSet; attempts: Attempt[] }) {
  const { t } = useTranslation();
  const sum = summarize(s, attempts);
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
        {rows.map(({ topic, sets }) => (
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
            {sets.length > 0 ? (
              <ul className="mt-2 grid gap-3">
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
  const [round, setRound] = useState<{ n: number; only?: string[] }>({ n: 0 });
  if (!set) return <Navigate to="/uben" replace />;
  return (
    <Runner
      key={round.n}
      set={set}
      only={round.only}
      onRestart={(only) => setRound((r) => ({ n: r.n + 1, only }))}
    />
  );
}
