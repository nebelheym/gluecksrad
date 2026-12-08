import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FLINKI_FURS, Flinki } from '../../components/mascot/Flinki';
import { Sheet } from '../../components/Sheet';
import { migrationPending } from '../../data/migrate';
import { NICK_MAX, useProfile } from '../../data/profile';
import { connect, syncAvailable, useSync } from '../../data/sync/engine';
import { setLanguage } from '../../i18n';
import { LANGUAGE_NAMES, LANGUAGES } from '../../i18n/languages';
import { isOnboarded, markOnboarded, useTour } from '../../lib/onboarding';
import { db } from '../questions/db';

/**
 * First visit: pick a nickname and a fox, optionally connect Google Drive. Every step can be skipped,
 * nothing leaves the device (only the Drive button talks to Google, and only when pressed).
 */
export function Welcome() {
  const { t, i18n } = useTranslation();
  const { profile, edit } = useProfile();
  const sync = useSync();
  const setTour = useTour((s) => s.setOpen);
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);
  const [nick, setNick] = useState('');
  const [fur, setFur] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOnboarded()) return;
    // On the new address the move of old data comes first: it may bring a profile and the onboarded flag.
    if (migrationPending()) return;
    // Someone who already has a profile, answers, or came through a share link is not new.
    if (profile.updatedAt !== '' || /^#[ce]=/.test(location.hash)) {
      markOnboarded();
      return;
    }
    let live = true;
    db.attempts
      .count()
      .then((n) => {
        if (!live) return;
        if (n > 0) markOnboarded();
        else setShow(true);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [profile.updatedAt]);

  const finish = (tour = false) => {
    markOnboarded();
    setShow(false);
    if (tour) setTour(true);
  };
  const saveProfile = () => {
    const n = nick.trim();
    // only touch the profile if the person chose something
    if (n || fur !== 0) edit({ nick: n, avatar: fur });
  };
  const next = () => {
    if (step === 1) saveProfile();
    setStep(step + 1);
  };
  const btn = 'rounded-button border border-field-border px-4 py-2 font-bold';
  const primary = 'rounded-button bg-accent px-4 py-2 font-bold text-on-accent';
  const connected = sync.status !== 'off';
  const lastStep = syncAvailable() ? 3 : 2;

  return (
    <Sheet open={show} title={t('welcome.title')} onClose={() => finish()} testId="welcome">
      <div className="flex flex-col gap-3">
        {step === 0 && (
          <>
            {/* first thing: the interface language (the browser's one is preselected); Arabic flips to RTL at once */}
            <fieldset
              aria-label={t('nav.language')}
              className="m-0 flex flex-wrap gap-2 border-0 p-0"
              data-testid="welcome-lang"
            >
              {LANGUAGES.map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={i18n.language === l}
                  lang={l}
                  data-testid={`welcome-lang-${l}`}
                  onClick={() => void setLanguage(l)}
                  className={`press-soft rounded-button border-2 px-3 py-1.5 font-bold ${
                    i18n.language === l
                      ? 'border-accent bg-accent-soft'
                      : 'border-field-border bg-surface'
                  }`}
                >
                  {LANGUAGE_NAMES[l]}
                </button>
              ))}
            </fieldset>
            <div className="flex items-center gap-3">
              <Flinki pose="greeting" size={88} />
              <h2 className="text-2xl font-extrabold">{t('welcome.title')}</h2>
            </div>
            <p>{t('welcome.intro')}</p>
            <p className="text-muted">{t('welcome.skipNote')}</p>
          </>
        )}
        {step === 1 && (
          <>
            <h2 className="text-xl font-extrabold">{t('welcome.nickTitle')}</h2>
            <label className="font-bold" htmlFor="welcome-nick">
              {t('profile.nick')}
            </label>
            <input
              id="welcome-nick"
              data-testid="welcome-nick"
              value={nick}
              maxLength={NICK_MAX}
              autoComplete="off"
              placeholder={t('welcome.nickExample')}
              onChange={(e) => setNick(e.target.value)}
              className="w-full rounded-2xl border-2 border-field-border bg-surface p-3 text-lg font-bold"
            />
            <p className="text-sm text-muted">{t('welcome.nickHint')}</p>
            <h3 className="font-bold">{t('profile.avatar')}</h3>
            <div className="flex flex-wrap gap-2">
              {FLINKI_FURS.map((_, i) => (
                <button
                  // biome-ignore lint/suspicious/noArrayIndexKey: fixed palette
                  key={i}
                  type="button"
                  aria-pressed={fur === i}
                  aria-label={t('profile.avatarN', { n: i + 1 })}
                  data-testid={`welcome-fur-${i}`}
                  onClick={() => setFur(i)}
                  className={`press-soft rounded-2xl border-2 p-1 ${
                    fur === i ? 'border-accent bg-accent-soft' : 'border-field-border bg-surface'
                  }`}
                >
                  <Flinki size={48} fur={i} teacher={false} />
                </button>
              ))}
            </div>
          </>
        )}
        {step === 2 && syncAvailable() && (
          <>
            <h2 className="text-xl font-extrabold">{t('sync.title')}</h2>
            <p>{t('welcome.syncBody')}</p>
            <p className="text-sm text-muted">{t('sync.privacy')}</p>
            {connected ? (
              <p role="status" className="font-bold" data-testid="welcome-synced">
                {t('welcome.syncOn')}
              </p>
            ) : (
              <button
                type="button"
                className={`${primary} self-start`}
                disabled={busy}
                data-testid="welcome-sync"
                onClick={async () => {
                  setBusy(true);
                  try {
                    await connect();
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {t('sync.connect')}
              </button>
            )}
            {!connected && sync.error && (
              <p role="status" className="font-bold">
                {t(sync.error === 'offline' ? 'sync.status.offline' : 'sync.status.denied')}
              </p>
            )}
          </>
        )}
        {step === lastStep && (
          <>
            <div className="flex items-center gap-3">
              <Flinki pose="cheer" size={88} fur={fur} />
              <h2 className="text-2xl font-extrabold">{t('welcome.readyTitle')}</h2>
            </div>
            <p>{t('welcome.ready')}</p>
          </>
        )}
        <div className="flex flex-wrap justify-between gap-2">
          {step < lastStep ? (
            <>
              <button
                type="button"
                className={btn}
                data-testid="welcome-skip"
                onClick={() => finish()}
              >
                {t('welcome.skipAll')}
              </button>
              <div className="flex gap-2">
                {step > 0 && (
                  <button type="button" className={btn} onClick={() => setStep(step - 1)}>
                    {t('help.back')}
                  </button>
                )}
                {step > 0 && !(step === 2 && connected) && (
                  <button type="button" className={btn} onClick={() => setStep(step + 1)}>
                    {t('welcome.later')}
                  </button>
                )}
                <button type="button" className={primary} data-testid="welcome-next" onClick={next}>
                  {step === 0 ? t('welcome.start') : t('help.next')}
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                className={btn}
                data-testid="welcome-tour"
                onClick={() => finish(true)}
              >
                {t('welcome.showTour')}
              </button>
              <button
                type="button"
                className={primary}
                data-testid="welcome-done"
                onClick={() => finish()}
              >
                {t('welcome.go')}
              </button>
            </>
          )}
        </div>
      </div>
    </Sheet>
  );
}
