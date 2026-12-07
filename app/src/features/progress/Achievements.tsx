import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { db } from '../questions/db';
import { type Achievement, type AchievementId, newlyDone } from './achievementRules';
import { achievementsOf } from './useAchievements';

const ICON: Record<AchievementId, string> = {
  first: '🐾',
  'correct-10': '⭐',
  'correct-100': '🌟',
  'correct-500': '💫',
  'streak-3': '🔥',
  'streak-7': '🔥',
  'streak-30': '🔥',
  topic: '📘',
  lesson: '🏆',
  types: '🧩',
  writer: '✍️',
  fixer: '🔁',
};

export function AchievementCard({ a, fresh = false }: { a: Achievement; fresh?: boolean }) {
  const { t, i18n } = useTranslation();
  const nf = new Intl.NumberFormat(i18n.language);
  return (
    <li
      data-testid={`ach-${a.id}`}
      data-done={a.done}
      className={`flex items-center gap-3 rounded-card p-3 shadow-card ${
        a.done ? 'bg-surface' : 'bg-surface opacity-60 grayscale'
      } ${fresh ? 'pop-in border-2 border-accent' : ''}`}
    >
      <span aria-hidden="true" className="text-3xl">
        {ICON[a.id]}
      </span>
      <span className="min-w-0">
        <span className="block font-extrabold">{t(`ach.${a.id}.title`)}</span>
        <span className="block text-sm text-muted">{t(`ach.${a.id}.desc`)}</span>
        {!a.done && a.goal > 1 && (
          <span className="block text-sm font-bold text-accent">
            {nf.format(a.value)} / {nf.format(a.goal)}
          </span>
        )}
      </span>
    </li>
  );
}

/** PRF-03: achievements earned during this run, shown on the result screen. */
export function NewAchievements({ before }: { before: Set<AchievementId> | null }) {
  const { t } = useTranslation();
  const [fresh, setFresh] = useState<Achievement[]>([]);
  useEffect(() => {
    if (!before) return;
    void db.attempts.toArray().then((a) => setFresh(newlyDone(before, achievementsOf(a))));
  }, [before]);
  if (!fresh.length) return null;
  return (
    <section className="mt-4" aria-live="polite" data-testid="new-achievements">
      <h2 className="mb-2 text-center text-xl font-extrabold text-accent">{t('ach.new')}</h2>
      <ul className="grid gap-2">
        {fresh.map((a) => (
          <AchievementCard key={a.id} a={a} fresh />
        ))}
      </ul>
    </section>
  );
}
