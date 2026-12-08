import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { markMigrated, migrationPending, runMigration } from '../data/migrate';

/** Offer to bring the data from the old address. Shown only on the new address, until done or declined. */
export function MigratePrompt() {
  const { t } = useTranslation();
  const [pending] = useState(migrationPending);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<'blocked' | 'timeout' | 'error' | null>(null);
  if (!pending) return null;

  const go = async () => {
    setBusy(true);
    setFail(null);
    const r = await runMigration();
    setBusy(false);
    if (r === 'done' || r === 'empty') {
      markMigrated();
      location.reload();
    } else setFail(r);
  };
  const skip = () => {
    markMigrated();
    location.reload();
  };

  return (
    <div
      role="status"
      className="fixed inset-x-3 top-3 z-50 mx-auto max-w-md rounded-card border border-ink/10 bg-bg p-4 shadow-lg"
    >
      <p className="font-bold text-ink">{t('migrate.title')}</p>
      <p className="mt-1 text-sm text-ink">{t('migrate.text')}</p>
      {fail && (
        <p className="mt-2 text-sm font-semibold text-ink" role="alert">
          {t(`migrate.fail.${fail}`)}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          className="rounded-card bg-accent px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
          onClick={() => void go()}
        >
          {busy ? t('migrate.busy') : t('migrate.go')}
        </button>
        <button
          type="button"
          disabled={busy}
          className="rounded-card border border-ink/20 px-3 py-1.5 text-sm text-ink"
          onClick={skip}
        >
          {t('migrate.skip')}
        </button>
      </div>
    </div>
  );
}
