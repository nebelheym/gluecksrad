import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../../components/Dialog';
import {
  connect,
  deleteRemote,
  disconnect,
  syncAvailable,
  syncNow,
  useSync,
} from '../../data/sync/engine';

/** SYNC-01…05: optional sync of the answers through the person's own Google Drive (hidden app folder). */
export function SyncPanel() {
  const { t, i18n } = useTranslation();
  const s = useSync();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!syncAvailable()) return null;

  const run = (fn: () => Promise<unknown>) => async () => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };
  const time = s.lastSync
    ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'short', timeStyle: 'short' }).format(
        new Date(s.lastSync),
      )
    : '';
  const btn = 'rounded-button border border-field-border bg-surface px-4 py-2 font-bold';
  const on = s.status !== 'off';

  let line = '';
  if (s.status === 'syncing') line = t('sync.status.syncing');
  else if (s.status === 'needsTap') line = t('sync.status.needsTap');
  else if (s.status === 'error')
    line = t(s.error === 'offline' ? 'sync.status.offline' : 'sync.status.error');
  else if (s.status === 'idle')
    line = time ? t('sync.status.done', { time }) : t('sync.status.waiting');

  return (
    <section
      className="mt-8 flex flex-col gap-3 rounded-card bg-surface p-5 shadow-card"
      aria-labelledby="sync-h"
      data-testid="sync-panel"
    >
      <h2 id="sync-h" className="text-xl font-extrabold">
        {t('sync.title')}
      </h2>
      {!on ? (
        <>
          <p className="text-muted">{t('sync.hint')}</p>
          <p className="text-muted">
            {t('sync.privacy')}{' '}
            <a className="underline" href={`${import.meta.env.BASE_URL}privacy.html`}>
              {t('sync.privacyLink')}
            </a>
          </p>
          <div>
            <button
              type="button"
              className="rounded-button bg-accent px-4 py-2 font-bold text-on-accent"
              disabled={busy}
              onClick={() => void run(connect)()}
              data-testid="sync-connect"
            >
              {t('sync.connect')}
            </button>
          </div>
          {s.error && (
            <p role="status" className="font-bold">
              {t(s.error === 'offline' ? 'sync.status.offline' : 'sync.status.denied')}
            </p>
          )}
        </>
      ) : (
        <>
          <p role="status" className="font-bold" data-testid="sync-status">
            {line}
          </p>
          {s.status === 'needsTap' && (
            <p className="text-muted" data-testid="sync-popup-hint">
              {t('sync.popupHint')}
            </p>
          )}
          {s.status === 'idle' && s.devices !== undefined && (
            <p data-testid="sync-devices">{t('sync.devices', { n: s.devices })}</p>
          )}
          {s.status === 'idle' && s.added > 0 && (
            <p data-testid="sync-added">{t('sync.added', { n: s.added })}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btn}
              disabled={busy || s.status === 'syncing'}
              onClick={() => void run(() => syncNow(true))()}
              data-testid="sync-now"
            >
              {t('sync.now')}
            </button>
            <button
              type="button"
              className={btn}
              disabled={busy}
              onClick={() => void run(disconnect)()}
              data-testid="sync-off"
            >
              {t('sync.disconnect')}
            </button>
            <button
              type="button"
              className={`${btn} text-again`}
              disabled={busy}
              onClick={() => setConfirm(true)}
              data-testid="sync-delete"
            >
              {t('sync.delete')}
            </button>
          </div>
          <p className="text-muted">{t('sync.what')}</p>
        </>
      )}
      <Dialog
        open={confirm}
        danger
        title={t('sync.deleteTitle')}
        hint={t('sync.deleteHint')}
        okLabel={t('sync.deleteOk')}
        onClose={() => setConfirm(false)}
        onSubmit={() => {
          setConfirm(false);
          void run(deleteRemote)();
        }}
      />
    </section>
  );
}
