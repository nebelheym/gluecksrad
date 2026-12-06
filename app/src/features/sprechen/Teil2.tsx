import photos from 'virtual:photos';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../../components/Dialog';
import { Timer } from '../../components/Timer';
import { sprechen } from '../../content/sprechen';
import { useStore } from '../../data/store';
import { cryptoInt } from '../../lib/random';
import { drawFromBag, pickPhotos } from './selection';
import { addUserPhotos, clearUserPhotos } from './userPhotos';
import { useUserPhotos } from './useUserPhotos';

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

const builtinThemen = sprechen.teil2.themen;
const photoUrl = (set: string, file: string) =>
  set.startsWith('user:') ? file : `${import.meta.env.BASE_URL}images/${set}/${file}`;

/** Teil 2: one photo per person, two different photos of one theme for a pair (SPK-03). */
export function Teil2({ names, log, onLog, onClearLog }: Props) {
  const { t } = useTranslation();
  const [themeId, setThemeId] = useState<string | null>(null);
  const [usedThemes, setUsedThemes] = useState<string[]>([]);
  const [shown, setShown] = useState<string[]>([]);
  const [files, setFiles] = useState<string[]>([]);
  const [speaker, setSpeaker] = useState(0);
  // Teil 2 without photos: a topic from a text list the teacher can edit
  const [textMode, setTextMode] = useState(false);
  const [topic, setTopic] = useState('');
  const [usedTopics, setUsedTopics] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const custom = useStore((s) => s.settings.textTopics);
  const setTextTopics = useStore((s) => s.setTextTopics);
  const topics = custom?.length ? custom : sprechen.textThemen.themen;
  const drawTopic = () => {
    const r = drawFromBag(topics, usedTopics, cryptoInt);
    if (!r) return;
    setUsedTopics(r.used);
    setTopic(r.item);
  };

  const own = useUserPhotos();
  const themen = [...builtinThemen, ...own.themes];
  const filesOf = (photoSet: string) =>
    photoSet.startsWith('user:')
      ? (own.urls[photoSet] ?? [])
      : (photos.manifest[photoSet]?.files ?? []);

  const theme = themen.find((x) => x.id === themeId) ?? null;
  const set = theme ? (filesOf(theme.photoSet).length ? true : undefined) : undefined;
  const count = Math.max(1, names.length);

  const showPhotos = (themeToUse: typeof theme, already: string[]) => {
    const list = themeToUse ? filesOf(themeToUse.photoSet) : [];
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
  const [ownMsg, setOwnMsg] = useState('');
  const loadOwn = async (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    const r = await addUserPhotos(files, t('sprechen.t2.ownTopic'));
    setOwnMsg(
      r.added ? t('toast.folderLoaded', { n: r.added, k: r.topics }) : t('toast.imagesSkipped'),
    );
    own.reload();
  };
  const removeOwn = async () => {
    await clearUserPhotos();
    setOwnMsg('');
    own.reload();
  };
  // the own pictures were reloaded: their object URLs changed, so show fresh ones
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the own pictures change
  useEffect(() => {
    if (!themeId?.startsWith('user:')) return;
    const th = themen.find((x) => x.id === themeId);
    if (th) showPhotos(th, []);
    else drawTheme();
  }, [own.urls]);

  const drawTheme = () => {
    if (textMode) return drawTopic();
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
  }, [names.join('\u0000'), textMode]);

  const who = names[speaker % count];
  const credit = (file: string) =>
    theme?.photoSet.startsWith('user:') ? undefined : photos.credits[`${theme?.photoSet}/${file}`];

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
          {textMode ? topic : (theme?.title ?? '')}
        </h3>
        <button
          type="button"
          onClick={drawTheme}
          className="rounded-button bg-accent px-4 py-2 font-extrabold text-white"
        >
          {t('sprechen.t2.draw')}
        </button>
        {!textMode && (
          <>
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
          </>
        )}
        {textMode && (
          <>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded-button border border-field-border bg-surface px-4 py-2 font-bold"
            >
              {t('desc.editTopics')}
            </button>
            <span className="text-sm text-muted">
              {t('desc.topicsLeft', {
                n: topics.filter((x) => !usedTopics.includes(x)).length || topics.length,
              })}
            </span>
          </>
        )}
        <label className="flex items-center gap-2 text-sm font-bold">
          <input
            type="checkbox"
            checked={textMode}
            onChange={(e) => setTextMode(e.target.checked)}
            className="size-5"
          />
          {t('sprechen.t2.textMode')}
        </label>
      </div>

      {!textMode && (
        <details className="rounded-card bg-surface p-3 shadow-card">
          <summary className="cursor-pointer font-bold">🖼️ {t('desc.loadImages')}</summary>
          <div className="mt-2 flex flex-col gap-2">
            <div className="flex flex-wrap gap-2">
              <label className="cursor-pointer rounded-button border border-field-border bg-bg px-3 py-1.5 font-bold">
                {t('desc.loadImages')}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  data-testid="own-files"
                  onChange={(e) => {
                    void loadOwn(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
              <label className="cursor-pointer rounded-button border border-field-border bg-bg px-3 py-1.5 font-bold">
                {t('desc.loadFolder')}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  webkitdirectory=""
                  data-testid="own-folder"
                  onChange={(e) => {
                    void loadOwn(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
              {own.count > 0 && (
                <button
                  type="button"
                  onClick={() => void removeOwn()}
                  className="rounded-button border border-field-border bg-bg px-3 py-1.5 font-bold text-again"
                >
                  {t('desc.clearImages', { n: own.count })}
                </button>
              )}
            </div>
            <p className="text-sm text-muted">{t('desc.imagesSaved')}</p>
            {ownMsg && (
              <p role="status" className="text-sm font-bold">
                {ownMsg}
              </p>
            )}
          </div>
        </details>
      )}

      {!textMode && files.length === 0 && theme && (
        <p className="text-muted">{t('sprechen.t2.noPhotos')}</p>
      )}
      {!textMode && (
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
      )}

      {(textMode || theme) && (
        <details open className="rounded-card bg-surface p-4 shadow-card">
          <summary className="cursor-pointer font-bold">{t('sprechen.t2.prompts')}</summary>
          <ul lang="de" dir="ltr" className="mt-2 list-disc ps-5 text-lead">
            {sprechen.teil2.einleitung.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
          {!textMode && theme && (
            <>
              <p className="mt-3 text-sm font-bold">{t('sprechen.t2.experience')}</p>
              <ul lang="de" dir="ltr" className="list-disc ps-5 text-lead">
                {theme.fragen.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </>
          )}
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
          onLog({
            names: who ? [who] : names,
            theme: (textMode ? topic : theme?.title) ?? '',
            seconds,
          })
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
      {editing && (
        <Dialog
          open
          title={t('dlg.picTopicsTitle')}
          hint={t('dlg.picTopicsHint')}
          field={{ value: topics.join('\n'), label: t('dlg.picTopicsTitle'), multiline: true }}
          okLabel={t('dlg.save')}
          onClose={() => setEditing(false)}
          onSubmit={(v) => {
            setTextTopics(v.split(/\n+/));
            setUsedTopics([]);
            setEditing(false);
          }}
        />
      )}
      {!textMode && set === undefined && theme && (
        <p className="text-muted">{t('sprechen.t2.noPhotos')}</p>
      )}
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
