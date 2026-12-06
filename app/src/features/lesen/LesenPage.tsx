import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams } from 'react-router-dom';
import { type LesenSet, lesenSets } from '../../content/lesen';
import { attemptsFor, wrongQuestionIds } from '../questions/log';
import { LesenRun } from './LesenRun';
import { asSetLike } from './scoring';

const latest = (): LesenSet[] =>
  lesenSets.filter((s) => !lesenSets.some((o) => o.id === s.id && o.version > s.version));
const card = 'rounded-card bg-surface p-4 shadow-card hover:outline-2 hover:outline-accent block';

export function LesenHub() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="mb-2 text-3xl font-extrabold">{t('lesen.title')}</h1>
      <p className="mb-4 text-muted">{t('lesen.pick')}</p>
      <ul className="grid gap-3">
        {latest().map((s) => (
          <li key={s.id}>
            <Link to={`/lesen/${s.id}`} className={card}>
              <span className="font-bold text-accent">{t('lesen.set', { n: s.number })}</span>
              <h2 lang="de" dir="ltr" className="text-start text-xl font-bold">
                {s.title}
              </h2>
              {!s.reviewed && <p className="text-sm text-muted">{t('lesen.unreviewed')}</p>}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

function useSet(): LesenSet | undefined {
  const { setId } = useParams();
  return latest().find((s) => s.id === setId);
}

export function LesenSetMenu() {
  const { t } = useTranslation();
  const set = useSet();
  if (!set) return <Navigate to="/lesen" replace />;
  return (
    <main className="mx-auto max-w-3xl p-6">
      <p className="mb-2">
        <Link to="/lesen" className="font-bold text-accent">
          ← {t('lesen.title')}
        </Link>
      </p>
      <h1 className="mb-1 text-3xl font-extrabold">{t('lesen.set', { n: set.number })}</h1>
      <p lang="de" dir="ltr" className="mb-1 text-start text-xl">
        {set.title}
      </p>
      {!set.reviewed && <p className="mb-3 text-sm text-muted">{t('lesen.unreviewed')}</p>}
      <h2 className="mt-4 text-xl font-extrabold">{t('lesen.ueben')}</h2>
      <p className="mb-2 text-muted">{t('lesen.uebenHint')}</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {set.teile.map((p) => (
          <li key={p.teil}>
            <Link
              to={`/lesen/${set.id}/teil${p.teil}`}
              className={card}
              data-testid={`teil-${p.teil}`}
            >
              <b>{t('lesen.part', { n: p.teil })}</b> · <span lang="de">{p.title}</span>
              <span className="block text-sm text-muted">
                {t('lesen.items', { n: p.items.length })}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <h2 className="mt-6 text-xl font-extrabold">{t('lesen.pruefung', { n: 45 })}</h2>
      <p className="mb-2 text-muted">{t('lesen.pruefungHint')}</p>
      <Link
        to={`/lesen/${set.id}/pruefung`}
        data-testid="start-pruefung"
        className="inline-block rounded-button bg-accent px-5 py-3 font-extrabold text-white"
      >
        {t('lesen.pruefung', { n: 45 })}
      </Link>
    </main>
  );
}

export function LesenMode() {
  const set = useSet();
  const { mode } = useParams();
  const [wrong, setWrong] = useState<string[] | null>(null);
  useEffect(() => {
    if (set && mode === 'fehler')
      void attemptsFor(asSetLike(set)).then((a) => setWrong(wrongQuestionIds(asSetLike(set), a)));
  }, [set, mode]);
  if (!set) return <Navigate to="/lesen" replace />;
  const all = set.teile.map((t) => t.teil);
  if (mode === 'pruefung') return <LesenRun key="p" set={set} mode="pruefung" teile={all} />;
  if (mode === 'fehler')
    return wrong ? <LesenRun key="f" set={set} mode="ueben" teile={all} only={wrong} /> : null;
  const m = /^teil([1-5])$/.exec(mode ?? '');
  if (!m) return <Navigate to={`/lesen/${set.id}`} replace />;
  return <LesenRun key={mode} set={set} mode="ueben" teile={[Number(m[1])]} />;
}
