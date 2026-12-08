import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { FLINKI_FURS, Flinki } from '../../components/mascot/Flinki';
import { NICK_MAX, useProfile } from '../../data/profile';
import { AchievementCard } from './Achievements';
import { bestStreak } from './achievementRules';
import { SharePanel } from './SharePanel';
import { computeStats } from './stats';
import { achievementsOf, useAttemptLog } from './useAchievements';

/** PRF-01/03: nickname, fox avatar, streaks, XP and achievements. */
export function ProfilePage() {
  const { t, i18n } = useTranslation();
  const { profile, edit } = useProfile();
  const log = useAttemptLog();
  const nf = new Intl.NumberFormat(i18n.language);
  const stats = log ? computeStats(log) : null;
  const list = log ? achievementsOf(log) : [];
  const done = list.filter((a) => a.done).length;
  return (
    <main className="mx-auto max-w-2xl p-6">
      <div className="mb-4 flex items-center gap-4">
        <Flinki pose="greeting" size={96} fur={profile.avatar} rank={stats?.rank ?? 0} />
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold" data-testid="profile-nick">
            {profile.nick.trim() || t('profile.defaultNick')}
          </h1>
          {stats && (
            <p className="text-muted">{t('profile.level', { l: nf.format(stats.level) })}</p>
          )}
        </div>
      </div>

      <section className="mb-6 rounded-card bg-surface p-4 shadow-card">
        <label className="block font-bold" htmlFor="nick">
          {t('profile.nick')}
        </label>
        <input
          id="nick"
          data-testid="nick-input"
          value={profile.nick}
          maxLength={NICK_MAX}
          autoComplete="off"
          placeholder={t('profile.defaultNick')}
          onChange={(e) => edit({ nick: e.target.value })}
          className="mt-1 w-full rounded-2xl border-2 border-field-border bg-surface p-3 text-lg font-bold"
        />
        <p className="mt-1 text-sm text-muted">{t('profile.nickHint')}</p>
        <h2 className="mt-4 mb-2 font-bold">{t('profile.avatar')}</h2>
        <div className="flex flex-wrap gap-2">
          {FLINKI_FURS.map((_, i) => (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed palette
              key={i}
              type="button"
              aria-pressed={profile.avatar === i}
              aria-label={t('profile.avatarN', { n: i + 1 })}
              data-testid={`avatar-${i}`}
              onClick={() => edit({ avatar: i })}
              className={`press-soft rounded-2xl border-2 p-1 ${
                profile.avatar === i
                  ? 'border-accent bg-accent-soft'
                  : 'border-field-border bg-surface'
              }`}
            >
              <Flinki size={52} fur={i} teacher={false} />
            </button>
          ))}
        </div>
      </section>

      {stats && log && (
        <ul className="mb-6 grid grid-cols-3 gap-2 text-center" data-testid="profile-stats">
          <li className="rounded-card bg-surface p-3 shadow-card">
            <span className="block text-2xl font-black text-accent">
              🔥 {nf.format(stats.streak)}
            </span>
            <span className="text-sm text-muted">{t('profile.streak')}</span>
          </li>
          <li className="rounded-card bg-surface p-3 shadow-card">
            <span className="block text-2xl font-black">{nf.format(bestStreak(log))}</span>
            <span className="text-sm text-muted">{t('profile.bestStreak')}</span>
          </li>
          <li className="rounded-card bg-surface p-3 shadow-card">
            <span className="block text-2xl font-black">{nf.format(stats.xp)}</span>
            <span className="text-sm text-muted">XP</span>
          </li>
        </ul>
      )}

      <h2 className="mb-2 text-xl font-extrabold">
        {t('ach.title')} · {t('ach.count', { c: done, n: list.length })}
      </h2>
      <ul className="grid gap-2 sm:grid-cols-2" data-testid="achievements">
        {[...list]
          .sort((a, b) => Number(b.done) - Number(a.done))
          .map((a) => (
            <AchievementCard key={a.id} a={a} />
          ))}
      </ul>
      <SharePanel />
      <p className="mt-6 text-sm text-muted">{t('profile.privacy')}</p>
      <p className="mt-2">
        <Link to="/uben" className="font-bold text-accent">
          {t('profile.toUben')}
        </Link>
      </p>
    </main>
  );
}

/** Small avatar + nick link to the profile (home screen). */
export function ProfileChip() {
  const { t } = useTranslation();
  const profile = useProfile((s) => s.profile);
  return (
    <Link
      to="/profile"
      data-testid="profile-chip"
      className="press-soft flex items-center gap-2 rounded-full border-2 border-field-border bg-surface py-0.5 ps-1 pe-3 font-black"
    >
      <Flinki size={28} fur={profile.avatar} />
      {profile.nick.trim() || t('profile.defaultNick')}
    </Link>
  );
}
