import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Dialog } from '../../components/Dialog';
import { useProfile } from '../../data/profile';
import {
  cleanNick,
  joinGroup,
  leaveGroup,
  loadTpr,
  pushProgress,
  TprError,
  type TprState,
} from '../../data/tpr';
import { db } from '../questions/db';

export const errKey = (e: unknown) => `tpr.err.${e instanceof TprError ? e.code : 'server'}`;

/** TPR-01: opt-in sharing of aggregates with the teacher of a group. Off until a code is entered. */
export function SharePanel() {
  const { t, i18n } = useTranslation();
  const nick = useProfile((s) => s.profile.nick);
  const [state, setState] = useState<TprState | null>(() => loadTpr());
  const [ask, setAsk] = useState(false);
  const [stop, setStop] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg('');
    try {
      await fn();
    } catch (e) {
      setMsg(t(errKey(e) as 'tpr.err.server'));
    } finally {
      setBusy(false);
    }
  };
  const send = () =>
    guard(async () => {
      await pushProgress(await db.attempts.toArray());
      setState(loadTpr());
    });
  const connect = (code: string) => {
    setAsk(false);
    return guard(async () => {
      await joinGroup(code, nick);
      setState(loadTpr());
      await pushProgress(await db.attempts.toArray());
      setState(loadTpr());
    });
  };
  const leave = () => {
    setStop(false);
    return guard(async () => {
      await leaveGroup();
      setState(null);
    });
  };

  const btn = 'rounded-button border border-field-border bg-surface px-4 py-2 font-bold';
  const last = state?.lastPush
    ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'short', timeStyle: 'short' }).format(
        new Date(state.lastPush),
      )
    : '';
  return (
    <section
      className="mt-6 flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card"
      aria-labelledby="tpr-h"
      data-testid="share-panel"
    >
      <h2 id="tpr-h" className="text-xl font-extrabold">
        {t('tpr.title')}
      </h2>
      {state ? (
        <>
          <p data-testid="tpr-on">{t('tpr.on', { code: state.groupCode, nick: state.nick })}</p>
          {last && <p className="text-sm text-muted">{t('tpr.last', { time: last })}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn} disabled={busy} onClick={() => void send()}>
              {t('tpr.sendNow')}
            </button>
            <button type="button" className={btn} disabled={busy} onClick={() => setAsk(true)}>
              {t('tpr.newCode')}
            </button>
            <button
              type="button"
              className={`${btn} text-again`}
              disabled={busy}
              onClick={() => setStop(true)}
            >
              {t('tpr.stop')}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-muted">{t('tpr.hint')}</p>
          {cleanNick(nick) ? (
            <div>
              <button
                type="button"
                className={btn}
                data-testid="tpr-connect"
                disabled={busy}
                onClick={() => setAsk(true)}
              >
                {t('tpr.connect')}
              </button>
            </div>
          ) : (
            <p className="text-sm font-bold text-again">{t('tpr.needNick')}</p>
          )}
        </>
      )}
      {msg && (
        <p role="alert" className="font-bold text-again">
          {msg}
        </p>
      )}
      <p className="text-sm">
        <Link to="/teacher" className="font-bold text-accent">
          {t('tpr.teacherLink')}
        </Link>
      </p>
      <Dialog
        open={ask}
        title={t('tpr.consentTitle')}
        hint={t('tpr.consent')}
        field={{ value: '', label: t('tpr.codeLabel') }}
        okLabel={t('tpr.share')}
        onClose={() => setAsk(false)}
        onSubmit={(v) => void connect(v)}
      />
      <Dialog
        open={stop}
        danger
        title={t('tpr.stopTitle')}
        hint={t('tpr.stopHint')}
        okLabel={t('tpr.stopOk')}
        onClose={() => setStop(false)}
        onSubmit={() => void leave()}
      />
    </section>
  );
}
