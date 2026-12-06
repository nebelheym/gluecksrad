import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { setLanguage } from '../i18n';
import { isLanguage, LANGUAGES, type Language } from '../i18n/languages';
import type { Scale } from '../lib/prefs';
import { Flinki } from './mascot/Flinki';

// Language names are shown in their own language, never translated.
const NAMES: Record<Language, string> = {
  de: 'Deutsch',
  en: 'English',
  ru: 'Русский',
  tr: 'Türkçe',
  ar: 'العربية',
  es: 'Español',
};

interface Props {
  scale: Scale;
  onScaleChange: (scale: Scale) => void;
}

export function Header({ scale, onScaleChange }: Props) {
  const { t, i18n } = useTranslation();
  const projector = scale === 'projector';
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-field-border bg-surface px-4 py-3">
      <Link
        to="/"
        className="flex items-center gap-2 text-xl font-extrabold text-accent"
        aria-label={t('nav.home')}
      >
        <Flinki pose="greeting" size={32} />
        Flinki
      </Link>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-pressed={projector}
          onClick={() => onScaleChange(projector ? 'normal' : 'projector')}
          className="rounded-button border border-field-border px-3 py-1.5 font-bold aria-pressed:bg-accent aria-pressed:text-white"
        >
          {t('nav.projector')}
        </button>
        <label className="flex items-center gap-2">
          <span className="sr-only">{t('nav.language')}</span>
          <select
            value={i18n.language}
            onChange={(e) => {
              if (isLanguage(e.target.value)) void setLanguage(e.target.value);
            }}
            className="rounded-button border border-field-border bg-surface px-2 py-1.5"
          >
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {NAMES[l]}
              </option>
            ))}
          </select>
        </label>
      </div>
    </header>
  );
}
