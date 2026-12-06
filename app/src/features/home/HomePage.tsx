import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Mascot } from '../../styles/buffel/Mascot';

export function HomePage() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-3xl p-6">
      <div className="mb-6 flex items-center gap-4">
        <Mascot size={72} />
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
        <div className="rounded-card bg-surface p-5 opacity-60 shadow-card" aria-disabled="true">
          <h2 className="text-2xl font-bold">{t('home.training')}</h2>
          <p className="text-muted">{t('home.trainingDesc')}</p>
          <p className="mt-2 font-bold text-good">{t('home.soon')}</p>
        </div>
      </div>
    </main>
  );
}
