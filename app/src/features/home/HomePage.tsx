import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from '../../components/icons';
import { Flinki } from '../../components/mascot/Flinki';
import { useUseMode } from '../../lib/useUseMode';
import { Mascot as Buffel } from '../../styles/buffel/Mascot';
import { ProfileChip } from '../progress/ProfilePage';
import { StatPills } from '../progress/StatPills';
import { DAILY_GOAL } from '../progress/stats';
import { useStats } from '../progress/useStats';

const BUFFEL_URL = 'https://buffel.pages.dev/';

interface Tile {
  to: string;
  icon: IconName;
  title: string;
  desc: string;
  color: string;
  wide?: boolean;
}

export function HomePage() {
  const { t } = useTranslation();
  const use = useUseMode();
  const stats = useStats();
  const goalDone = (stats?.todayCorrect ?? 0) >= DAILY_GOAL;
  const tiles: Tile[] = [
    {
      to: '/uben',
      icon: 'check',
      title: t('uben.title'),
      desc: t('home.ubenDesc'),
      color: 'bg-accent',
      wide: true,
    },
    {
      to: '/sprechen',
      icon: 'mic',
      title: t('home.training'),
      desc: t('home.trainingDesc'),
      color: 'bg-(--color-tile-blue)',
      wide: true,
    },
    {
      to: '/sprechen-ai',
      icon: 'mic',
      title: t('spa.title'),
      desc: t('spa.card'),
      color: 'bg-(--color-tile-blue)',
    },
    {
      to: '/schreiben',
      icon: 'pen',
      title: t('sch.title'),
      desc: t('home.schreibenDesc'),
      color: 'bg-(--color-tile-rose)',
    },
    {
      to: '/lesen',
      icon: 'book',
      title: t('lesen.title'),
      desc: t('home.lesenDesc'),
      color: 'bg-(--color-tile-green)',
    },
    {
      to: '/hoeren',
      icon: 'ear',
      title: t('hoeren.title'),
      desc: t('home.hoerenDesc'),
      color: 'bg-(--color-tile-purple)',
    },
    {
      to: '/wheel',
      icon: 'wheel',
      title: t('mode.wheel'),
      desc: t('home.wheelDesc'),
      color: 'bg-(--color-tile-amber)',
    },
  ];
  // solo: what one student practises alone; group: what the teacher runs for the whole class
  const solo = ['/uben', '/sprechen-ai', '/lesen', '/hoeren'];
  const group = ['/sprechen', '/wheel'];
  const shown = tiles.filter((x) => (use === 'solo' ? solo : group).includes(x.to));
  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-6">
      <div className="mb-5 flex items-end gap-3">
        <span className="relative flex-none" data-testid="home-fox">
          <Flinki
            pose={goalDone ? 'cheer' : 'greeting'}
            size={84}
            wave={!goalDone}
            rank={stats?.rank ?? 0}
          />
          {stats && stats.streak >= 2 && (
            <span
              className="absolute -bottom-1 -end-3 rounded-full bg-accent px-2 py-0.5 text-sm font-black text-white shadow-card"
              role="img"
              aria-label={t('stats.streak', { n: stats.streak })}
            >
              🔥{stats.streak}
            </span>
          )}
        </span>
        <h1 className="press-soft rounded-card border-2 border-field-border bg-surface px-4 py-3 text-xl font-extrabold">
          {t('home.choose')}
        </h1>
      </div>
      <div className="flex flex-wrap items-start gap-2">
        <div className="mb-4">
          <ProfileChip />
        </div>
        <StatPills />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {shown.map((x) => (
          <Link
            key={x.to}
            to={x.to}
            className={`press flex flex-col justify-between gap-3 rounded-[1.25rem] p-4 text-white ${x.color} ${x.wide ? 'col-span-2 flex-row items-center' : 'min-h-36'}`}
          >
            <span className="grid size-11 flex-none place-items-center rounded-2xl bg-white/25">
              <Icon name={x.icon} />
            </span>
            <span className={x.wide ? 'flex-1' : ''}>
              <h2 className="text-xl leading-tight font-black">{x.title}</h2>
              <p className="mt-1 text-sm leading-snug">{x.desc}</p>
            </span>
          </Link>
        ))}
      </div>
      <a
        href={BUFFEL_URL}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="buffel-link"
        className="mt-6 press-soft flex items-center gap-3 rounded-card border-2 border-field-border bg-surface p-4"
      >
        <Buffel size={40} />
        <span className="font-bold">{t('home.buffel')}</span>
      </a>
    </main>
  );
}
