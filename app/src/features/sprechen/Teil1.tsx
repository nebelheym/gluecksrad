import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Timer } from '../../components/Timer';
import { sprechen } from '../../content/sprechen';
import { cryptoInt } from '../../lib/random';
import { drawFromBag } from './selection';

interface Props {
  /** names of the people who are up now (one person or a pair) */
  names: string[];
}

/** Teil 1: six Leitpunkte, a Zusatzfrage without repeats and a 2-minute timer per person (SPK-02). */
export function Teil1({ names }: Props) {
  const { t } = useTranslation();
  const [speaker, setSpeaker] = useState(0);
  const [used, setUsed] = useState<string[]>([]);
  const [extra, setExtra] = useState<string | null>(null);

  const ids = sprechen.teil1.zusatzfragen.map((q) => q.id);
  const drawExtra = () => {
    const r = drawFromBag(ids, used, cryptoInt);
    if (!r) return;
    setUsed(r.used);
    setExtra(sprechen.teil1.zusatzfragen.find((q) => q.id === r.item)?.text ?? null);
  };
  const next = () => {
    setSpeaker((i) => (i + 1) % Math.max(1, names.length));
    setExtra(null);
  };
  const who = names[speaker % Math.max(1, names.length)];

  return (
    <div className="flex flex-col gap-4">
      {who && (
        <p className="text-lead font-bold" aria-live="polite">
          {t('sprechen.t1.speaker', { name: who })}
        </p>
      )}
      <h3 className="text-heading font-extrabold">{t('sprechen.t1.points')}</h3>
      {/* learning content: always German, left to right */}
      <ul lang="de" dir="ltr" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {sprechen.teil1.leitpunkte.map((p, i) => (
          <li
            key={p.id}
            className="flex items-center gap-3 rounded-card bg-surface p-4 text-title font-extrabold shadow-card"
          >
            <span className="flex size-9 flex-none items-center justify-center rounded-full bg-accent text-lead text-white">
              {i + 1}
            </span>
            {p.text}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={drawExtra}
          className="rounded-button bg-accent px-5 py-2.5 font-extrabold text-white"
        >
          {t('sprechen.t1.extra')}
        </button>
        {names.length > 1 && (
          <button
            type="button"
            onClick={next}
            className="rounded-button border border-field-border bg-surface px-4 py-2.5 font-bold"
          >
            {t('sprechen.t1.next')}
          </button>
        )}
      </div>
      {extra && (
        <p
          lang="de"
          dir="ltr"
          className="rounded-card border-2 border-accent bg-accent-soft p-4 text-title font-extrabold"
        >
          {extra}
        </p>
      )}

      <Timer part="teil1" resetKey={`${who ?? ''}:${speaker}:${names.join()}`} />
    </div>
  );
}
