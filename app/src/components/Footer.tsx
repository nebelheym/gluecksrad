import { useTranslation } from 'react-i18next';

// Datenschutz and Impressum must be reachable from every page (DSGVO Art. 13, DDG § 5).
export function Footer() {
  const { t } = useTranslation();
  const base = import.meta.env.BASE_URL;
  return (
    <footer className="mt-10 flex flex-wrap justify-center gap-4 border-t border-field-border px-4 py-4 text-sm text-muted">
      <a className="underline" href={`${base}privacy.html`}>
        {t('footer.privacy')}
      </a>
      <a className="underline" href={`${base}impressum.html`}>
        {t('footer.imprint')}
      </a>
    </footer>
  );
}
