import { useTranslation } from 'react-i18next';
import { DAILY_GOAL } from './stats';
import { useStats } from './useStats';

function Flame() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-3 2-5 5-5 8-1-1-2-2-2-4-2 2-3 4-3 6 0 4 3 7 7 7z" />
    </svg>
  );
}

/** Streak, XP and a level bar for the home screen. Hidden until there is at least one answer. */
export function StatPills() {
  const { t, i18n } = useTranslation();
  const stats = useStats();
  if (!stats || stats.xp + stats.streak === 0) return null;
  const nf = new Intl.NumberFormat(i18n.language);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" data-testid="stat-pills">
      <span
        className="press-soft flex items-center gap-1 rounded-full border-2 border-field-border bg-surface px-3 py-1 font-black text-accent"
        role="img"
        aria-label={t('stats.streak', { n: stats.streak })}
      >
        <Flame />
        {nf.format(stats.streak)}
      </span>
      <span
        className="press-soft flex items-center gap-2 rounded-full border-2 border-field-border bg-surface px-3 py-1 font-black"
        role="img"
        aria-label={t('stats.xp', { n: stats.xp, l: stats.level })}
      >
        {nf.format(stats.xp)} XP
        <span className="h-2.5 w-16 overflow-hidden rounded-full bg-divider">
          <span
            className="block h-full rounded-full bg-gradient-to-r from-[#f5b800] to-accent-2"
            style={{ width: `${stats.levelXp}%` }}
          />
        </span>
      </span>
      <span
        className="press-soft flex items-center gap-2 rounded-full border-2 border-field-border bg-surface px-3 py-1 font-black"
        data-testid="daily-goal"
        role="img"
        aria-label={t('goal.label', { c: Math.min(stats.todayCorrect, DAILY_GOAL), n: DAILY_GOAL })}
      >
        {stats.todayCorrect >= DAILY_GOAL ? '🎯✓' : '🎯'}
        <span className="text-sm">
          {nf.format(Math.min(stats.todayCorrect, DAILY_GOAL))}/{nf.format(DAILY_GOAL)}
        </span>
        <span className="h-2.5 w-16 overflow-hidden rounded-full bg-divider">
          <span
            className="block h-full rounded-full bg-good"
            style={{ width: `${(Math.min(stats.todayCorrect, DAILY_GOAL) / DAILY_GOAL) * 100}%` }}
          />
        </span>
      </span>
    </div>
  );
}
