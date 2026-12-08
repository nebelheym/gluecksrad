import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Flinki, type FlinkiPose } from '../../components/mascot/Flinki';
import { Sheet } from '../../components/Sheet';
import { useTour } from '../../lib/onboarding';

interface Step {
  id: 'hello' | 'parts' | 'practice' | 'gloss' | 'sync' | 'group';
  pose: FlinkiPose;
  /** a place to jump to from this step */
  to?: string;
}

const STEPS: readonly Step[] = [
  { id: 'hello', pose: 'greeting' },
  { id: 'parts', pose: 'teacher' },
  { id: 'practice', pose: 'cheer', to: '/uben' },
  { id: 'gloss', pose: 'wink' },
  { id: 'sync', pose: 'calm', to: '/uben' },
  { id: 'group', pose: 'proud', to: '/profile' },
];

/** The "?" help: a short tour through what is here and where to tap. Shows nothing it does not need to. */
export function HelpTour() {
  const { open, setOpen } = useTour();
  const { t } = useTranslation();
  const nav = useNavigate();
  const [i, setI] = useState(0);
  const step = STEPS[i] ?? STEPS[0];
  const last = i === STEPS.length - 1;
  const close = () => {
    setOpen(false);
    setI(0);
  };
  const btn = 'rounded-button border border-field-border px-4 py-2 font-bold';
  return (
    <Sheet open={open} title={t('help.title')} onClose={close} testId="help-tour">
      {step && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <Flinki pose={step.pose} size={72} />
            <h2 className="text-xl font-extrabold">
              {t(`help.${step.id}.title` as 'help.hello.title')}
            </h2>
          </div>
          <p className="whitespace-pre-line" data-testid="help-body">
            {t(`help.${step.id}.body` as 'help.hello.body')}
          </p>
          {step.to && (
            <button
              type="button"
              className="self-start font-bold text-accent underline"
              onClick={() => {
                close();
                nav(step.to as string);
              }}
            >
              {t(`help.${step.id}.go` as 'help.practice.go')}
            </button>
          )}
          <p className="text-sm text-muted" aria-live="polite">
            {t('help.step', { n: i + 1, total: STEPS.length })}
          </p>
          <div className="flex justify-between gap-2">
            <button type="button" className={btn} onClick={close}>
              {t('help.close')}
            </button>
            <div className="flex gap-2">
              {i > 0 && (
                <button type="button" className={btn} onClick={() => setI(i - 1)}>
                  {t('help.back')}
                </button>
              )}
              <button
                type="button"
                data-testid="help-next"
                className="rounded-button bg-accent px-4 py-2 font-bold text-on-accent"
                onClick={() => (last ? close() : setI(i + 1))}
              >
                {last ? t('help.done') : t('help.next')}
              </button>
            </div>
          </div>
        </div>
      )}
    </Sheet>
  );
}
