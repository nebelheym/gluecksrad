import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from '../../components/icons';
import { Flinki } from '../../components/mascot/Flinki';
import { useTeacherMode } from '../../lib/useTeacherMode';
import { useUseMode } from '../../lib/useUseMode';
import { Mascot as Buffel } from '../../styles/buffel/Mascot';
import { ProfileChip } from '../progress/ProfilePage';
import { StatPills } from '../progress/StatPills';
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
  const teacher = useTeacherMode();
  const stats = useStats();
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
    {
      to: '/teacher',
      icon: 'chart',
      title: t('tpr.t.groupResults'),
      desc: t('home.resultsDesc'),
      color: 'bg-(--color-tile-green)',
    },
  ];
  // solo: what one student practises alone; group: what the teacher runs for the whole class
  // '/sprechen-ai' (Sprechen with AI) is hidden for now: still rough. The route and code stay.
  const solo = ['/uben', '/lesen', '/hoeren'];
  const group = ['/sprechen', '/wheel', '/teacher'];
  const shown = tiles.filter(
    (x) => (use === 'solo' ? solo : group).includes(x.to) && (x.to !== '/teacher' || teacher),
  );
  // a lone last tile would leave a hole: let it span the full row
  const spanLast = shown.filter((x) => !x.wide).length % 2 === 1;
  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-8">
      <div className="mb-5 flex items-end gap-3">
        <span className="relative flex-none" data-testid="home-fox">
          <Flinki pose="greeting" size={84} wave rank={stats?.rank ?? 0} />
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
        {shown.map((x, i) => (
          <Link
            key={x.to}
            to={x.to}
            data-testid={x.to === '/teacher' ? 'group-results' : undefined}
            className={`press flex flex-col justify-between gap-3 rounded-[1.25rem] p-4 text-white sm:p-5 ${x.color} ${x.wide || (spanLast && i === shown.length - 1) ? 'col-span-2 min-h-28 flex-row items-center' : 'min-h-40'}`}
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
