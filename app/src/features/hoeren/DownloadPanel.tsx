import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { clearAudioCache, downloadSet, formatBytes, type SetStatus, setStatus } from './audio';

/** LH-05: offline audio of a set — status, size and a download button. */
export function DownloadPanel({ ids }: { ids: string[] }) {
  const { t, i18n } = useTranslation();
  const [st, setSt] = useState<SetStatus | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState(false);
  const key = ids.join(',');
  // biome-ignore lint/correctness/useExhaustiveDependencies: key stands for ids
  const refresh = useCallback(() => setStatus(ids).then(setSt), [key]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const go = async () => {
    setErr(false);
    setBusy(0);
    try {
      await downloadSet(ids, setBusy);
    } catch {
      setErr(true);
    }
    setBusy(null);
    await refresh();
  };

  if (!st) return null;
  const full = st.cached === st.total;
  return (
    <section className="rounded-card bg-surface p-3 shadow-card" data-testid="download-panel">
      <h2 className="font-extrabold">{t('hoeren.offline')}</h2>
      <p data-testid="download-status" className={full ? 'font-bold text-good' : 'text-muted'}>
        {full ? t('hoeren.dlDone') : t('hoeren.dlPartial', { c: st.cached, n: st.total })}
        {st.totalBytes > 0 && ` · ${formatBytes(st.totalBytes, i18n.language)}`}
      </p>
      {err && (
        <p role="alert" className="font-bold text-again">
          {t('hoeren.dlFailed')}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {!full && (
          <button
            type="button"
            data-testid="download"
            disabled={busy !== null}
            onClick={go}
            className="press rounded-2xl bg-accent px-4 py-2 font-black text-white disabled:opacity-60"
          >
            {busy !== null ? t('hoeren.dlBusy', { c: busy, n: st.total }) : t('hoeren.dl')}
          </button>
        )}
        {st.cached > 0 && (
          <button
            type="button"
            className="rounded-button border border-field-border bg-surface px-4 py-2 font-bold"
            onClick={() => void clearAudioCache().then(refresh)}
          >
            {t('hoeren.dlRemove')}
          </button>
        )}
      </div>
    </section>
  );
}
