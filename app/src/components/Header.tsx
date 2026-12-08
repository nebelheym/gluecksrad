import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { setLanguage } from '../i18n';
import { isLanguage, LANGUAGES, type Language } from '../i18n/languages';
import { useTour } from '../lib/onboarding';
import type { Scale } from '../lib/prefs';
import { setGloss, useGloss } from '../lib/useGloss';
import { useTeacherMode } from '../lib/useTeacherMode';
import { setUseMode, useUseMode } from '../lib/useUseMode';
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
  const use = useUseMode();
  const teacher = useTeacherMode();
  const gloss = useGloss();
  // on the home screen in group mode the results are a tile there: keep the header light
  const onHomeGroup = useLocation().pathname === '/' && use === 'group';
  const openTour = useTour((st) => st.setOpen);
  // group and projector mode are teacher tools: without the teacher code they are off and hidden
  useEffect(() => {
    if (teacher) return;
    if (use === 'group') setUseMode('solo');
    if (scale === 'projector') onScaleChange('normal');
  }, [teacher, use, scale, onScaleChange]);
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-field-border bg-bg px-4 py-3">
      <Link
        to="/"
        className="flex items-center gap-2 text-xl font-extrabold text-accent"
        aria-label={t('nav.home')}
      >
        <Flinki pose="calm" size={32} />
        Flinki
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        {teacher && !onHomeGroup && (
          <Link
            to="/teacher"
            data-testid="group-results"
            className="rounded-button border border-field-border px-3 py-1.5 font-bold"
          >
            {t('tpr.t.groupResults')}
          </Link>
        )}
        {teacher && (
          <fieldset
            aria-label={t('use.label')}
            className="m-0 flex overflow-hidden rounded-button border border-field-border p-0"
          >
            {(['solo', 'group'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={use === m}
                data-testid={`use-${m}`}
                onClick={() => setUseMode(m)}
                className="px-3 py-1.5 font-bold aria-pressed:bg-accent aria-pressed:text-white"
              >
                {t(`use.${m}` as const)}
              </button>
            ))}
          </fieldset>
        )}
        {teacher && use === 'group' && (
          <button
            type="button"
            aria-pressed={projector}
            data-testid="projector"
            onClick={() => onScaleChange(projector ? 'normal' : 'projector')}
            className="rounded-button border border-field-border px-3 py-1.5 font-bold aria-pressed:bg-accent aria-pressed:text-white"
          >
            {t('nav.projector')}
          </button>
        )}
        <button
          type="button"
          aria-pressed={gloss}
          data-testid="gloss-toggle"
          title={t('gloss.toggle')}
          aria-label={t('gloss.toggle')}
          onClick={() => setGloss(!gloss)}
          className="rounded-button border border-field-border px-3 py-1.5 font-bold aria-pressed:bg-accent aria-pressed:text-white"
        >
          Aa
        </button>
        <button
          type="button"
          data-testid="help-button"
          title={t('help.title')}
          aria-label={t('help.title')}
          onClick={() => openTour(true)}
          className="rounded-button border border-field-border px-3 py-1.5 font-bold"
        >
          ?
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
