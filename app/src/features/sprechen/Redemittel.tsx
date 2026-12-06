import { useTranslation } from 'react-i18next';
import type { RedemittelGroup } from '../../content/sprechen';
import { sprechen } from '../../content/sprechen';

const ORDER: RedemittelGroup[] = [
  'vorschlagen',
  'zustimmen',
  'ablehnen',
  'nachfragen',
  'zusammenfassen',
];
const TITLE: Record<RedemittelGroup, string> = {
  vorschlagen: 'Vorschlagen',
  zustimmen: 'Zustimmen',
  ablehnen: 'Ablehnen',
  nachfragen: 'Nachfragen',
  zusammenfassen: 'Zusammenfassen',
};

/** Phrases for planning together (SPK-04). Collapsible, so it never covers the points. */
export function Redemittel() {
  const { t } = useTranslation();
  return (
    <details className="rounded-card bg-surface p-4 shadow-card">
      <summary className="cursor-pointer font-bold">💡 {t('sprechen.t3.redemittel')}</summary>
      <div lang="de" dir="ltr" className="mt-3 grid gap-4 sm:grid-cols-2">
        {ORDER.map((g) => (
          <section key={g}>
            <h4 className="font-extrabold text-accent">{TITLE[g]}</h4>
            <ul className="list-disc ps-5">
              {sprechen.redemittel[g].map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </details>
  );
}
