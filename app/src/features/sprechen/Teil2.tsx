import photos from 'virtual:photos';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Timer } from '../../components/Timer';
import { sprechen } from '../../content/sprechen';
import { cryptoInt } from '../../lib/random';
import { drawFromBag, pickPhotos } from './selection';

export interface LogEntry {
  names: string[];
  theme: string;
  seconds: number;
}

interface Props {
  /** names of the people who are up now (one person or a pair) */
  names: string[];
  log: LogEntry[];
  onLog: (e: LogEntry) => void;
  onClearLog: () => void;
}

const themen = sprechen.teil2.themen;
const photoUrl = (set: string, file: string) => `${import.meta.env.BASE_URL}images/${set}/${file}`;

/** Teil 2: one photo per person, two different photos of one theme for a pair (SPK-03). */
export function Teil2({ names, log, onLog, onClearLog }: Props) {
  const { t } = useTranslation();
  const [themeId, setThemeId] = useState<string | null>(null);
  const [usedThemes, setUsedThemes] = useState<string[]>([]);
  const [shown, setShown] = useState<string[]>([]);
  const [files, setFiles] = useState<string[]>([]);
  const [speaker, setSpeaker] = useState(0);

  const theme = themen.find((x) => x.id === themeId) ?? null;
  const set = theme ? photos.manifest[theme.photoSet] : undefined;
  const count = Math.max(1, names.length);

  const showPhotos = (themeToUse: typeof theme, already: string[]) => {
    const list = themeToUse ? (photos.manifest[themeToUse.photoSet]?.files ?? []) : [];
    const pick = pickPhotos(list, count, already, cryptoInt);
    setFiles(pick);
    setShown([...already, ...pick]);
  };

  const chooseTheme = (id: string) => {
    const th = themen.find((x) => x.id === id) ?? null;
    setThemeId(id);
    setShown([]);
    showPhotos(th, []);
  };
  const drawTheme = () => {
    const r = drawFromBag(
      themen.map((x) => x.id),
      usedThemes,
      cryptoInt,
    );
    if (!r) return;
    setUsedThemes(r.used);
    chooseTheme(r.item);
  };

  // a new pair gets a new theme automatically
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per drawn group
  useEffect(() => {
    setSpeaker(0);
    drawTheme();
  }, [names.join('\u0000')]);

  const who = names[speaker % count];
  const credit = (file: string) => photos.credits[`${theme?.photoSet}/${file}`];

  const copy = () => {
    const text = log
      .map(
        (e) =>
          `${e.names.join(' & ')}\t${e.theme}\t${Math.floor(e.seconds / 60)}:${String(e.seconds % 60).padStart(2, '0')}`,
      )
      .join('\n');
    void navigator.clipboard?.writeText(text);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-heading font-extrabold" lang="de" dir="ltr">
          {theme?.title ?? ''}
        </h3>
        <button
          type="button"
          onClick={drawTheme}
          className="rounded-button bg-accent px-4 py-2 font-extrabold text-white"
        >
          {t('sprechen.t2.draw')}
        </button>
        <button
          type="button"
          onClick={() => theme && showPhotos(theme, shown)}
          className="rounded-button border border-field-border bg-surface px-4 py-2 font-bold"
        >
          {t('sprechen.t2.newPhoto')}
        </button>
        <label className="flex items-center gap-2 text-sm font-bold">
          {t('sprechen.t2.pick')}
          <select
            value={themeId ?? ''}
            onChange={(e) => chooseTheme(e.target.value)}
            lang="de"
            dir="ltr"
            className="rounded-button border border-field-border bg-surface px-2 py-1.5"
          >
            {themen.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
          </select>
        </label>
      </div>

      {files.length === 0 && theme && <p className="text-muted">{t('sprechen.t2.noPhotos')}</p>}
      <ul className={`grid gap-4 ${files.length > 1 ? 'md:grid-cols-2' : ''}`}>
        {files.map((f, i) => {
          const c = credit(f);
          const person = names[i];
          return (
            <li
              key={f}
              className={`flex flex-col gap-2 rounded-card bg-surface p-3 shadow-card ${i === speaker % count ? 'outline-4 outline-accent' : ''}`}
            >
              {person && (
                <p className="font-extrabold">{t('sprechen.t2.photoOf', { name: person })}</p>
              )}
              <Photo src={photoUrl(theme?.photoSet ?? '', f)} alt={theme?.title ?? ''} />
              {c && (
                <p className="text-caption text-muted">
                  <a href={c.page} target="_blank" rel="noreferrer" className="underline">
                    {t('sprechen.t2.credit', { author: c.author, source: c.source })}
                  </a>
                  {' · '}
                  {t('sprechen.t2.license')}: {c.license.replace(/\s*\(.*\)$/, '')}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      {theme && (
        <details open className="rounded-card bg-surface p-4 shadow-card">
          <summary className="cursor-pointer font-bold">{t('sprechen.t2.prompts')}</summary>
          <ul lang="de" dir="ltr" className="mt-2 list-disc ps-5 text-lead">
            {sprechen.teil2.einleitung.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm font-bold">{t('sprechen.t2.experience')}</p>
          <ul lang="de" dir="ltr" className="list-disc ps-5 text-lead">
            {theme.fragen.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </details>
      )}

      {names.length > 1 && (
        <button
          type="button"
          onClick={() => setSpeaker((i) => (i + 1) % count)}
          className="self-start rounded-button border border-field-border bg-surface px-4 py-2 font-bold"
        >
          {t('sprechen.t1.next')}
        </button>
      )}
      {who && (
        <p className="font-bold" aria-live="polite">
          {t('sprechen.t1.speaker', { name: who })}
        </p>
      )}

      <Timer
        part="teil2"
        resetKey={`${who ?? ''}:${speaker}:${names.join()}`}
        onStop={(seconds) =>
          onLog({ names: who ? [who] : names, theme: theme?.title ?? '', seconds })
        }
      />

      <section className="rounded-card bg-surface p-4 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold">📋 {t('sprechen.log')}</h3>
          {log.length > 0 && (
            <span className="flex gap-3 text-sm">
              <button type="button" onClick={copy} className="underline">
                {t('sprechen.logCopy')}
              </button>
              <button type="button" onClick={onClearLog} className="underline">
                {t('sprechen.logClear')}
              </button>
            </span>
          )}
        </div>
        {log.length === 0 ? (
          <p className="text-sm text-muted">{t('sprechen.logEmpty')}</p>
        ) : (
          <ol className="mt-2 flex flex-col gap-1">
            {log.map((e, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: append-only session list
              <li key={i} className="flex justify-between gap-3">
                <span>
                  {e.names.join(' & ')} · <span lang="de">{e.theme}</span>
                </span>
                <span dir="ltr" className="font-bold tabular-nums">
                  {Math.floor(e.seconds / 60)}:{String(e.seconds % 60).padStart(2, '0')}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
      {set === undefined && theme && <p className="text-muted">{t('sprechen.t2.noPhotos')}</p>}
    </div>
  );
}

function Photo({ src, alt }: { src: string; alt: string }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new photo clears the error
  useEffect(() => setFailed(false), [src]);
  if (failed) {
    return (
      <p className="flex aspect-[4/3] items-center justify-center rounded-button bg-bg p-4 text-center text-muted">
        {t('sprechen.t2.offline')}
      </p>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      lang="de"
      onError={() => setFailed(true)}
      className="max-h-[60vh] w-full rounded-button object-contain"
    />
  );
}
