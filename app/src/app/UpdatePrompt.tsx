import { useRegisterSW } from 'virtual:pwa-register/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';

const HOUR = 60 * 60 * 1000;

/** PWA-02.4: no banner on exam routes, in projector mode or while a timer is counting. */
export function shouldShowUpdate(
  needRefresh: boolean,
  pathname: string,
  dataset: { scale?: string; timer?: string },
): boolean {
  return (
    needRefresh && !isExamRoute(pathname) && dataset.scale !== 'projector' && dataset.timer !== 'on'
  );
}

function useBusyFlags() {
  const [, bump] = useState(0);
  useEffect(() => {
    const mo = new MutationObserver(() => bump((n) => n + 1));
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-scale', 'data-timer'],
    });
    return () => mo.disconnect();
  }, []);
  return document.documentElement.dataset;
}

/** True while an exam run is on screen: an update banner must not interrupt it (PWA-02.4). */
export function isExamRoute(pathname: string): boolean {
  return /\/pruefung(\/|$)/.test(pathname);
}

// PWA-02: new version downloads in the background; the user decides when to reload.
export function UpdatePrompt() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const dataset = useBusyFlags();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = () => {
        if (navigator.onLine) void reg.update().catch(() => {});
      };
      check();
      setInterval(check, HOUR);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });

  // closed banner comes back on the next check (needRefresh stays true until reload)
  useEffect(() => {
    if (!needRefresh) return;
    const id = setInterval(() => setNeedRefresh(true), HOUR);
    return () => clearInterval(id);
  }, [needRefresh, setNeedRefresh]);

  if (!shouldShowUpdate(needRefresh, pathname, dataset)) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md items-center gap-3 rounded-card border border-ink/10 bg-bg p-3 shadow-lg"
    >
      <span className="flex-1 text-sm text-ink">{t('update.available')}</span>
      <button
        type="button"
        className="rounded-card bg-accent px-3 py-1.5 text-sm font-semibold text-white"
        onClick={() => void updateServiceWorker(true)}
      >
        {t('update.reload')}
      </button>
      <button
        type="button"
        aria-label={t('update.dismiss')}
        className="px-2 text-ink"
        onClick={() => setNeedRefresh(false)}
      >
        ×
      </button>
    </div>
  );
}
