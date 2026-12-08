import { useTranslation } from 'react-i18next';

// Datenschutz must be reachable from every page (DSGVO Art. 12, 13). Impressum is deferred (docs: legal check 08.12.2026).
export function Footer() {
  const { t } = useTranslation();
  const base = import.meta.env.BASE_URL;
  return (
    <footer className="mt-10 flex flex-wrap justify-center gap-4 border-t border-field-border px-4 py-4 text-sm text-muted">
      <a className="underline" href={`${base}privacy.html`}>
        {t('footer.privacy')}
      </a>
    </footer>
  );
}
