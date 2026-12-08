import { useTranslation } from 'react-i18next';
import { Gloss } from '../../components/Gloss';
import type { LesenItem } from '../../content/lesen';

/** What a task needs to be shown: Lesen and Hören items both fit. */
export type ItemLike = Pick<
  LesenItem,
  'id' | 'type' | 'text' | 'options' | 'correct' | 'explanation' | 'explanationReviewed'
> & { ref?: string; gap?: number };

import { Flinki, poseForAnswer } from '../../components/mascot/Flinki';
import { pickExplanation, splitGerman } from '../questions/explain';

interface Props {
  item: ItemLike;
  number: number;
  /** Zuordnung: ids of the ads */
  adIds: string[];
  answer: string | undefined;
  onAnswer: (a: string) => void;
  /** show the verdict and the explanation (Üben after answering; summary) */
  reveal: boolean;
  /** answers are locked */
  locked: boolean;
  /** Zuordnung: offer "X" (no ad fits). Hören has no X. */
  allowX?: boolean;
}

const LETTERS = ['a', 'b', 'c'];

/** One task: question, answer buttons, and (Üben) the verdict with the explanation in the UI language. */
export function ItemView({
  item,
  number,
  adIds,
  answer,
  onAnswer,
  reveal,
  locked,
  allowX = true,
}: Props) {
  const { t, i18n } = useTranslation();
  const choices: { value: string; label: string }[] =
    item.type === 'richtigFalsch'
      ? [
          { value: 'richtig', label: 'Richtig' },
          { value: 'falsch', label: 'Falsch' },
        ]
      : item.type === 'zuordnung'
        ? (allowX ? [...adIds, 'X'] : adIds).map((v) => ({ value: v, label: v }))
        : (item.options ?? []).map((o, i) => ({
            value: LETTERS[i] ?? '',
            label: `${LETTERS[i]}) ${o}`,
          }));
  const ex = reveal ? pickExplanation(item, i18n.language) : null;
  const right = answer === item.correct;
  const compact = item.type === 'zuordnung';

  return (
    <li
      className="flex flex-col gap-2 rounded-card bg-surface p-3 shadow-card"
      data-testid={`item-${number}`}
    >
      <p className="flex items-baseline gap-2 font-bold">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
          {number}
        </span>
        {item.type === 'luecke' ? (
          <span>{t('lesen.gap', { n: number })}</span>
        ) : (
          <span lang="de" dir="ltr" className="text-start">
            <Gloss text={item.text} />
          </span>
        )}
      </p>
      {item.ref && <p className="text-sm text-muted">{t('lesen.textLabel', { id: item.ref })}</p>}
      <div lang="de" dir="ltr" className={compact ? 'flex flex-wrap gap-2' : 'grid gap-2'}>
        {choices.map((c) => {
          const picked = answer === c.value;
          const state = reveal
            ? c.value === item.correct
              ? 'border-good bg-good-bg'
              : picked
                ? 'border-again bg-again-bg'
                : 'border-field-border bg-surface opacity-60'
            : picked
              ? 'border-accent bg-accent-soft'
              : 'border-field-border bg-surface';
          return (
            <button
              key={c.value}
              type="button"
              aria-pressed={picked}
              disabled={locked}
              onClick={() => onAnswer(c.value)}
              data-testid={`item-${number}-${c.value}`}
              className={`rounded-button border-2 px-3 py-2 text-start font-bold ${compact ? 'min-w-11 text-center' : ''} ${state}`}
            >
              {c.label}
            </button>
          );
        })}
      </div>
      {reveal && (
        <div aria-live="polite" className="flex flex-col gap-1">
          <p
            className={`flex items-center gap-2 font-extrabold ${right ? 'text-good' : 'text-again'}`}
            data-testid={`verdict-${number}`}
          >
            <Flinki pose={poseForAnswer(right)} size={28} />
            <span>
              {right ? '✓' : '✗'} {!answer && t('lesen.noAnswer')}
            </span>
          </p>
          {ex && (
            <div data-testid={`explanation-${number}`}>
              <p lang={ex.lang} dir={ex.lang === 'ar' ? 'rtl' : 'ltr'} className="text-start">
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
                        <span key={i}>{s.text}</span>
                      ),
                    )}
              </p>
              {ex.unverified && (
                <p className="text-sm text-muted" data-testid="unverified">
                  {t('uben.unverified')}
                </p>
              )}
              {ex.fallback && <p className="text-sm text-muted">{t('uben.fallback')}</p>}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
