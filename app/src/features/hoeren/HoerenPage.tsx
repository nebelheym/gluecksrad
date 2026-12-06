import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams } from 'react-router-dom';
import { type HoerenSet, hoerenSets } from '../../content/hoeren';
import { attemptsFor, wrongQuestionIds } from '../questions/log';
import { DownloadPanel } from './DownloadPanel';
import { HoerenRun } from './HoerenRun';
import { setLikeOf } from './setLike';

const latest = (): HoerenSet[] =>
  hoerenSets.filter((s) => !hoerenSets.some((o) => o.id === s.id && o.version > s.version));
const card = 'rounded-card bg-surface p-4 shadow-card hover:outline-2 hover:outline-accent block';

export function HoerenHub() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="mb-2 text-3xl font-extrabold">{t('hoeren.title')}</h1>
      <p className="mb-4 text-muted">{t('lesen.pick')}</p>
      <ul className="grid gap-3">
        {latest().map((s) => (
          <li key={s.id}>
            <Link to={`/hoeren/${s.id}`} className={card}>
              <span className="font-bold text-accent">{t('hoeren.set', { n: s.number })}</span>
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

function useSet(): HoerenSet | undefined {
  const { setId } = useParams();
  return latest().find((s) => s.id === setId);
}

export function HoerenSetMenu() {
  const { t } = useTranslation();
  const set = useSet();
  if (!set) return <Navigate to="/hoeren" replace />;
  const ids = set.teile.flatMap((p) => p.tracks.map((tr) => tr.id));
  return (
    <main className="mx-auto max-w-3xl p-6">
      <p className="mb-2">
        <Link to="/hoeren" className="font-bold text-accent">
          ← {t('hoeren.title')}
        </Link>
      </p>
      <h1 className="mb-1 text-3xl font-extrabold">{t('hoeren.set', { n: set.number })}</h1>
      <p lang="de" dir="ltr" className="mb-1 text-start text-xl">
        {set.title}
      </p>
      {!set.reviewed && <p className="mb-3 text-sm text-muted">{t('lesen.unreviewed')}</p>}
      <DownloadPanel ids={ids} />
      <h2 className="mt-4 text-xl font-extrabold">{t('lesen.ueben')}</h2>
      <p className="mb-2 text-muted">{t('hoeren.uebenHint')}</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {set.teile.map((p) => (
          <li key={p.teil}>
            <Link
              to={`/hoeren/${set.id}/teil${p.teil}`}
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
      <h2 className="mt-6 text-xl font-extrabold">{t('lesen.pruefung', { n: 25 })}</h2>
      <p className="mb-2 text-muted">{t('hoeren.pruefungHint')}</p>
      <Link
        to={`/hoeren/${set.id}/pruefung`}
        data-testid="start-pruefung"
        className="inline-block rounded-button bg-accent px-5 py-3 font-extrabold text-white"
      >
        {t('lesen.pruefung', { n: 25 })}
      </Link>
    </main>
  );
}

export function HoerenMode() {
  const set = useSet();
  const { mode } = useParams();
  const [wrong, setWrong] = useState<string[] | null>(null);
  useEffect(() => {
    if (set && mode === 'fehler')
      void attemptsFor(setLikeOf(set)).then((a) => setWrong(wrongQuestionIds(setLikeOf(set), a)));
  }, [set, mode]);
  if (!set) return <Navigate to="/hoeren" replace />;
  const all = set.teile.map((t) => t.teil);
  if (mode === 'pruefung') return <HoerenRun key="p" set={set} mode="pruefung" teile={all} />;
  if (mode === 'fehler')
    return wrong ? <HoerenRun key="f" set={set} mode="ueben" teile={all} only={wrong} /> : null;
  const m = /^teil([1-4])$/.exec(mode ?? '');
  if (!m) return <Navigate to={`/hoeren/${set.id}`} replace />;
  return <HoerenRun key={mode} set={set} mode="ueben" teile={[Number(m[1])]} />;
}
