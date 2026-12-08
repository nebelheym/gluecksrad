import { createContext, Fragment, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cleanWord, lookupWord } from '../content/glossary';
import { useGloss } from '../lib/useGloss';

/** Exam mode switches the hints off: `<GlossAllowed value={false}>`. Default: allowed. */
const GlossAllowed = createContext(true);
export const GlossProvider = GlossAllowed.Provider;

// only one bubble at a time on the screen
let closeActive: (() => void) | null = null;

const TOKEN = /(\s+)/;
const HAS_LETTER = /\p{L}/u;

/**
 * German text whose words can be tapped to see a translation in the interface language.
 * Renders plain text when hints are off or not allowed (exam). Text must not sit inside a button.
 */
export function Gloss({ text }: { text: string }) {
  const allowed = useContext(GlossAllowed);
  const on = useGloss();
  const { t, i18n } = useTranslation();
  const [active, setActive] = useState<{ i: number; word: string } | null>(null);

  useEffect(() => {
    if (!active) return;
    const close = () => setActive(null);
    closeActive = close;
    return () => {
      if (closeActive === close) closeActive = null;
    };
  }, [active]);

  if (!allowed || !on) return <>{text}</>;
  const lang = i18n.language;
  const hit = active ? lookupWord(active.word, lang) : null;

  return (
    <>
      {text.split(TOKEN).map((tok, i) =>
        HAS_LETTER.test(tok) ? (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: tokens are positional
            key={i}
            type="button"
            data-testid="gloss-word"
            className="m-0 cursor-help border-0 bg-transparent p-0 font-[inherit] text-inherit underline decoration-dotted decoration-1 underline-offset-4"
            onClick={() => {
              closeActive?.();
              setActive({ i, word: tok });
            }}
          >
            {tok}
          </button>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: tokens are positional
          <Fragment key={i}>{tok}</Fragment>
        ),
      )}
      {active && (
        <span
          role="status"
          data-testid="gloss-bubble"
          className="fixed inset-x-3 bottom-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-card bg-ink p-3 text-start text-base font-bold text-white shadow-card"
        >
          <span lang={hit?.lang ?? undefined} dir="auto">
            <span lang="de" dir="ltr" className="me-2 opacity-80">
              {hit?.lemma ?? cleanWord(active.word)}
            </span>
            {hit?.text ?? (hit ? t('gloss.noTranslation') : t('gloss.unknown'))}
          </span>
          <button
            type="button"
            aria-label={t('gloss.close')}
            className="rounded-button px-2 text-xl font-black"
            onClick={() => setActive(null)}
          >
            ×
          </button>
        </span>
      )}
    </>
  );
}
