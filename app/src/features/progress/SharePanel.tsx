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
  const [agree, setAgree] = useState(false);
  const [code, setCode] = useState('');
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
  const connect = () => {
    setAsk(false);
    setAgree(false);
    setCode('');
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
      {ask && (
        <div
          className="flex flex-col gap-2 rounded-card border-2 border-accent bg-accent-soft p-4"
          data-testid="tpr-plate"
        >
          <h3 className="font-extrabold">{t('tpr.consentTitle')}</h3>
          <ul className="list-disc ps-5">
            <li>{t('tpr.consent.sees')}</li>
            <li>{t('tpr.consent.never')}</li>
            <li>{t('tpr.consent.nick')}</li>
            <li>{t('tpr.consent.stop')}</li>
          </ul>
          <label className="flex items-start gap-2 font-bold">
            <input
              type="checkbox"
              className="mt-1"
              checked={agree}
              data-testid="tpr-agree"
              onChange={(e) => setAgree(e.target.checked)}
            />
            {t('tpr.consent.check')}
          </label>
          <label className="font-bold" htmlFor="tpr-code">
            {t('tpr.codeLabel')}
          </label>
          <input
            id="tpr-code"
            value={code}
            maxLength={6}
            autoComplete="off"
            onChange={(e) => setCode(e.target.value)}
            className="rounded-2xl border-2 border-field-border bg-surface p-3 text-lg font-bold"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btn}
              disabled={!agree || code.trim().length !== 6}
              onClick={() => void connect()}
            >
              {t('tpr.share')}
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => {
                setAsk(false);
                setAgree(false);
                setCode('');
              }}
            >
              {t('dlg.cancel')}
            </button>
          </div>
        </div>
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
