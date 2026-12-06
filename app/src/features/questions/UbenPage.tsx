import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams } from 'react-router-dom';
import { type QuestionSet, questionSets } from '../../content/questions';
import type { Attempt } from '../../data/types';
import { DataPanel } from './DataPanel';
import { db } from './db';
import { summarize } from './log';
import { Runner } from './Runner';

/** Latest version of every set (older versions stay for old Blooket reports, QST-06). */
const latest = (): QuestionSet[] =>
  questionSets.filter((s) => !questionSets.some((o) => o.id === s.id && o.version > s.version));

export function UbenHub() {
  const { t } = useTranslation();
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  useEffect(() => {
    void db.attempts.toArray().then(setAttempts);
  }, []);
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="mb-2 text-3xl font-extrabold">{t('uben.title')}</h1>
      <p className="mb-4 text-muted">{t('uben.pick')}</p>
      <ul className="grid gap-3">
        {latest().map((s) => {
          const sum = summarize(s, attempts);
          return (
            <li key={s.id}>
              <Link
                to={`/uben/${s.id}`}
                className="block rounded-card bg-surface p-4 shadow-card hover:outline-2 hover:outline-accent"
              >
                <span className="font-bold text-accent">
                  {s.level} #{s.number}
                </span>
                <h2 lang="de" dir="ltr" className="text-start text-xl font-bold">
                  {s.title}
                </h2>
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
        })}
      </ul>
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
