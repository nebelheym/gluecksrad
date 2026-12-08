import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../../components/Dialog';
import { useSyncTick } from '../../data/sync/useSyncTick';
import { leaveQuietly } from '../../data/tpr';
import { attemptCount, exportLog, importLog, wipeAllData } from './log';

/** iPhone/iPad Safari that is not installed to the Home Screen can lose data after 7 days (SEC-08.3). */
export function needsHomeScreenHint(): boolean {
  const ua = navigator.userAgent;
  const ios =
    /iPhone|iPad|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches;
  return ios && !standalone;
}

/** Asks the browser not to evict our data. Called at the first saved attempt. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export function HomeScreenHint() {
  const { t } = useTranslation();
  if (!needsHomeScreenHint()) return null;
  return (
    <p className="rounded-card bg-accent-soft p-3" data-testid="ios-hint">
      {t('uben.data.iosHint')}
    </p>
  );
}

export function DataPanel() {
  const { t } = useTranslation();
  const [count, setCount] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [confirm, setConfirm] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const refresh = () => void attemptCount().then(setCount);
  const tick = useSyncTick();
  // biome-ignore lint/correctness/useExhaustiveDependencies: load once and after sync
  useEffect(refresh, [tick]);

  const doExport = async () => {
    const blob = new Blob([await exportLog()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `startklar-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const doImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const n = await importLog(await f.text());
      setMsg(t('uben.data.importDone', { n }));
      refresh();
    } catch {
      setMsg(t('uben.data.importFail'));
    }
    if (file.current) file.current.value = '';
  };
  const doWipe = async () => {
    await leaveQuietly(); // TPR-04.3: also remove what the teacher could see
    await wipeAllData();
    location.reload();
  };

  const btn = 'rounded-button border border-field-border bg-surface px-4 py-2 font-bold';
  return (
    <section
      className="mt-8 flex flex-col gap-3 rounded-card bg-surface p-5 shadow-card"
      aria-labelledby="data-h"
    >
      <h2 id="data-h" className="text-xl font-extrabold">
        {t('uben.data.title')}
      </h2>
      <p className="text-muted">{t('uben.data.hint')}</p>
      {count !== null && <p data-testid="attempt-count">{t('uben.data.count', { n: count })}</p>}
      <HomeScreenHint />
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} onClick={() => void doExport()}>
          {t('uben.data.export')}
        </button>
        <button type="button" className={btn} onClick={() => file.current?.click()}>
          {t('uben.data.import')}
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          data-testid="import-file"
          onChange={(e) => void doImport(e.target.files?.[0])}
        />
        <button type="button" className={`${btn} text-again`} onClick={() => setConfirm(true)}>
          {t('uben.data.wipe')}
        </button>
      </div>
      {msg && (
        <p role="status" className="font-bold">
          {msg}
        </p>
      )}
      <Dialog
        open={confirm}
        danger
        title={t('uben.data.wipeTitle')}
        hint={t('uben.data.wipeHint')}
        okLabel={t('uben.data.wipeOk')}
        onClose={() => setConfirm(false)}
        onSubmit={() => void doWipe()}
      />
    </section>
  );
}
