import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { type Explained, pickExplanation, splitGerman } from './explain';

/** QST-05: explanation in the UI language (German as fallback), German words kept LTR. */
export function ExplanationBox({ q }: { q: Explained }) {
  const { t, i18n } = useTranslation();
  const ex = pickExplanation(q, i18n.language);
  if (!ex) return null;
  return (
    <div className="rounded-card bg-surface p-4 shadow-card" data-testid="explanation">
      <h2 className="mb-1 text-sm font-bold uppercase text-muted">{t('uben.explanation')}</h2>
      <p lang={ex.lang} dir={ex.lang === 'ar' ? 'rtl' : 'ltr'} className="text-start text-lg">
        {ex.lang === 'de'
          ? ex.text
          : splitGerman(ex.text).map((s, i) =>
              s.german ? (
                // biome-ignore lint/suspicious/noArrayIndexKey: static segments
                <span key={i} lang="de" dir="ltr">
                  {s.text}
                </span>
              ) : (
                // biome-ignore lint/suspicious/noArrayIndexKey: static segments
                <Fragment key={i}>{s.text}</Fragment>
              ),
            )}
      </p>
      {ex.fallback && <p className="mt-2 text-sm text-muted">{t('uben.fallback')}</p>}
      {ex.unverified && (
        <p className="mt-2 text-sm text-muted" data-testid="unverified">
          {t('uben.unverified')}
        </p>
      )}
    </div>
  );
}
