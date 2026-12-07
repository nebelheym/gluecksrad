import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Flinki } from '../../components/mascot/Flinki';
import { Mascot as Buffel } from '../../styles/buffel/Mascot';

const BUFFEL_URL = 'https://buffel.pages.dev/';

export function HomePage() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-3xl p-6">
      <div className="mb-6 flex items-center gap-4">
        <Flinki pose="greeting" size={72} />
        <h1 className="text-3xl font-extrabold">{t('home.choose')}</h1>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          to="/wheel"
          className="rounded-card bg-surface p-5 shadow-card hover:outline-2 hover:outline-accent"
        >
          <h2 className="text-2xl font-bold">{t('mode.wheel')}</h2>
          <p className="text-muted">{t('home.wheelDesc')}</p>
        </Link>
        <Link
          to="/sprechen"
          className="rounded-card bg-surface p-5 shadow-card hover:outline-2 hover:outline-accent"
        >
          <h2 className="text-2xl font-bold">{t('home.training')}</h2>
          <p className="text-muted">{t('home.trainingDesc')}</p>
        </Link>
        <Link
          to="/lesen"
          className="rounded-card bg-surface p-5 shadow-card hover:outline-2 hover:outline-accent"
        >
          <h2 className="text-2xl font-bold">{t('lesen.title')}</h2>
          <p className="text-muted">{t('home.lesenDesc')}</p>
        </Link>
        <Link
          to="/hoeren"
          className="rounded-card bg-surface p-5 shadow-card hover:outline-2 hover:outline-accent"
        >
          <h2 className="text-2xl font-bold">{t('hoeren.title')}</h2>
          <p className="text-muted">{t('home.hoerenDesc')}</p>
        </Link>
        <Link
          to="/uben"
          className="rounded-card bg-surface p-5 shadow-card hover:outline-2 hover:outline-accent"
        >
          <h2 className="text-2xl font-bold">{t('uben.title')}</h2>
          <p className="text-muted">{t('home.ubenDesc')}</p>
        </Link>
      </div>
      <a
        href={BUFFEL_URL}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="buffel-link"
        className="mt-6 flex items-center gap-3 rounded-card bg-surface p-4 shadow-card hover:outline-2 hover:outline-accent"
      >
        <Buffel size={40} />
        <span className="font-bold">{t('home.buffel')}</span>
      </a>
    </main>
  );
}
