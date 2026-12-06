import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/Dialog';
import { isEncryptedHash, isShareHash, parseShare } from '../data/share';
import { MAX_CLASSES, useStore } from '../data/store';
import type { ClassRecord } from '../data/types';

// Captured before the router starts: the link is `#c=…`/`#e=…`, which is not a route.
const incoming =
  typeof location !== 'undefined' && isShareHash(location.hash) ? location.hash : null;
if (incoming) history.replaceState(null, '', `${location.pathname}${location.search}#/wheel`);

/** Opens a class shared by link (this app's or the old site's): asks for the password if needed, then confirms. */
export function ShareImport() {
  const { t } = useTranslation();
  const deviceId = useStore((s) => s.deviceId);
  const [stage, setStage] = useState<'pw' | 'confirm' | 'toast' | null>(null);
  const [cls, setCls] = useState<ClassRecord | null>(null);
  const [msg, setMsg] = useState('');
  const [tries, setTries] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once for the incoming link
  useEffect(() => {
    if (!incoming) return;
    if (isEncryptedHash(incoming)) setStage('pw');
    else
      parseShare(incoming, deviceId)
        .then((c) => {
          setCls(c);
          setStage('confirm');
        })
        .catch(() => {
          setMsg(t('toast.shareBad'));
          setStage('toast');
        });
  }, []);

  const tryPassword = async (pw: string) => {
    if (!incoming) return;
    try {
      setCls(await parseShare(incoming, deviceId, pw));
      setStage('confirm');
    } catch {
      setMsg(t('toast.pwWrong'));
      if (tries + 1 >= 3) setStage('toast');
      setTries(tries + 1);
    }
  };

  const classCount = useStore.getState().classes.length;
  return (
    <>
      {stage === 'pw' && (
        <Dialog
          open
          title={t('dlg.pwTitle')}
          hint={tries > 0 ? `${msg} ${t('dlg.pwHint')}` : t('dlg.pwHint')}
          field={{ value: '', label: t('dlg.pwTitle'), password: true }}
          okLabel={t('dlg.ok')}
          onClose={() => setStage(null)}
          onSubmit={(v) => void tryPassword(v)}
        />
      )}
      {stage === 'confirm' && cls && (
        <Dialog
          open
          title={t('dlg.importTitle')}
          hint={t('dlg.importHint', { name: cls.name, n: cls.students.length })}
          okLabel={t('dlg.importBtn')}
          onClose={() => setStage(null)}
          onSubmit={() => {
            if (classCount >= MAX_CLASSES) setMsg(t('toast.classLimit', { n: MAX_CLASSES }));
            else if (useStore.getState().addClasses([cls]))
              setMsg(t('toast.shareImported', { name: cls.name }));
            setStage('toast');
          }}
        />
      )}
      {stage === 'toast' && msg && (
        <p
          role="status"
          className="fixed inset-x-0 bottom-4 z-50 mx-auto w-fit rounded-button bg-ink px-4 py-2 font-bold text-white"
        >
          {msg}
        </p>
      )}
    </>
  );
}
