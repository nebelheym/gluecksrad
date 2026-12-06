import { useTranslation } from 'react-i18next';
import { FLINKI_POSES, Flinki } from '../../components/mascot/Flinki';

/** A small gallery of the mascot's poses (for review, and as a reference for the screens). */
export function FlinkiPage() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="mb-1 text-3xl font-extrabold">{t('mascot.title')}</h1>
      <p className="mb-4 text-muted">{t('mascot.intro')}</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {FLINKI_POSES.map((p) => (
          <li
            key={p}
            className="flex flex-col items-center gap-2 rounded-card bg-surface p-4 shadow-card"
          >
            <Flinki pose={p} size={112} title={t(`mascot.${p}`)} />
            <span className="font-bold">{t(`mascot.${p}`)}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}
