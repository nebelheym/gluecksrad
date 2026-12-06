import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Timer } from '../../components/Timer';
import type { Situation } from '../../content/sprechen';
import { sprechen } from '../../content/sprechen';
import { cryptoInt } from '../../lib/random';
import { Redemittel } from './Redemittel';
import { assignSituations, drawFromBag, makeGroups } from './selection';

const situations = sprechen.teil3.situationen;
const byId = (id: string | undefined) => situations.find((s) => s.id === id);

function SituationCard({ s }: { s: Situation }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      <h4 lang="de" dir="ltr" className="text-heading font-extrabold">
        {s.title}
      </h4>
      <p lang="de" dir="ltr" className="text-lead">
        {s.aufgabe}
      </p>
      <p className="font-bold text-ink-2">{t('sprechen.t3.points')}</p>
      <ol lang="de" dir="ltr" className="grid gap-2 sm:grid-cols-2">
        {s.leitpunkte.map((p, i) => (
          <li
            key={p}
            className="flex items-center gap-3 rounded-card bg-accent-soft p-3 text-title font-extrabold"
          >
            <span className="flex size-8 flex-none items-center justify-center rounded-full bg-accent text-body text-white">
              {i + 1}
            </span>
            {p}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Teil 3 for the pair drawn by the wheel: one situation, its points, Redemittel and a 6-minute timer. */
export function Teil3Pair({ names }: { names: string[] }) {
  const { t } = useTranslation();
  const [used, setUsed] = useState<string[]>([]);
  const [id, setId] = useState<string | null>(null);

  const draw = () => {
    const r = drawFromBag(
      situations.map((x) => x.id),
      used,
      cryptoInt,
    );
    if (!r) return;
    setUsed(r.used);
    setId(r.item);
  };
  // a new pair gets a new situation automatically
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per drawn group
  useEffect(draw, [names.join('\u0000')]);

  const s = byId(id ?? undefined);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={draw}
          className="rounded-button bg-accent px-4 py-2 font-extrabold text-white"
        >
          {t('sprechen.t3.newSituation')}
        </button>
        <label className="flex items-center gap-2 text-sm font-bold">
          {t('sprechen.t3.pickSituation')}
          <select
            value={id ?? ''}
            onChange={(e) => setId(e.target.value)}
            lang="de"
            dir="ltr"
            className="rounded-button border border-field-border bg-surface px-2 py-1.5"
          >
            {situations.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {s && (
        <div className="rounded-card bg-surface p-5 shadow-card">
          <SituationCard s={s} />
        </div>
      )}
      <Redemittel />
      <Timer part="teil3" resetKey={names.join()} />
    </div>
  );
}

/** "Whole group": splits everybody present into pairs / groups, each with its own situation (SPK-04). */
export function Teil3Group({ students }: { students: { id: string; name: string }[] }) {
  const { t } = useTranslation();
  const [size, setSize] = useState(2);
  const [groups, setGroups] = useState<{ ids: string[]; situation: string }[]>([]);
  const key = students.map((x) => x.id).join();

  const split = () => {
    if (students.length < 2) {
      setGroups([]);
      return;
    }
    const g = makeGroups(
      students.map((x) => x.id),
      size,
      cryptoInt,
    );
    const sit = assignSituations(
      situations.map((x) => x.id),
      g.length,
      cryptoInt,
    );
    setGroups(g.map((ids, i) => ({ ids, situation: sit[i] ?? '' })));
  };
  // split again when the size or the people present change
  // biome-ignore lint/correctness/useExhaustiveDependencies: size and attendance only
  useEffect(split, [size, key]);

  const nameOf = (id: string) => students.find((x) => x.id === id)?.name ?? '?';
  const copy = () => {
    const text = groups
      .map(
        (g, i) => `${i + 1}. ${g.ids.map(nameOf).join(' & ')}: ${byId(g.situation)?.title ?? ''}`,
      )
      .join('\n');
    void navigator.clipboard?.writeText(text);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 font-bold">
          {t('pairs.groupSize')}
          <select
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
            className="rounded-button border border-field-border bg-surface px-2 py-1.5"
          >
            <option value={2}>{t('pairs.size2')}</option>
            <option value={3}>{t('pairs.size3')}</option>
            <option value={4}>{t('pairs.size4')}</option>
          </select>
        </label>
        <button
          type="button"
          onClick={split}
          className="rounded-button bg-accent px-4 py-2 font-extrabold text-white"
        >
          {t('sprechen.t3.shuffle')}
        </button>
        {groups.length > 0 && (
          <button
            type="button"
            onClick={copy}
            className="rounded-button border border-field-border bg-surface px-4 py-2 font-bold"
          >
            {t('pairs.copy')}
          </button>
        )}
        <span className="text-muted">{t('toast.groupsMade', { n: groups.length })}</span>
      </div>

      {students.length < 2 && <p className="text-muted">{t('toast.needTwo')}</p>}

      <Timer part="teil3" resetKey={key} />
      <Redemittel />

      <ul className="grid gap-4 xl:grid-cols-2">
        {groups.map((g, i) => {
          const s = byId(g.situation);
          return (
            <li
              key={g.ids.join()}
              className="flex flex-col gap-3 rounded-card bg-surface p-5 shadow-card"
            >
              <p className="text-heading font-extrabold">
                {g.ids.length === 2
                  ? t('pairs.pairNo', { n: i + 1 })
                  : t('pairs.groupNo', { n: i + 1 })}
                {': '}
                {g.ids.map(nameOf).join(' · ')}
              </p>
              {s && <SituationCard s={s} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
