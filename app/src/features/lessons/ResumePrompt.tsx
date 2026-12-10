/** LSN-08: "continue where you stopped?" card shown before a run that has a saved point. */
import { useTranslation } from 'react-i18next';
import { Flinki } from '../../components/mascot/Flinki';
import type { ResumePoint } from './resume';

export function ResumePrompt({
  point,
  onContinue,
  onRestart,
}: {
  point: ResumePoint;
  onContinue: () => void;
  onRestart: () => void;
}) {
  const { t } = useTranslation();
  const i = point.idx + 1;
  return (
    <section
      data-testid="resume"
      className="mb-4 flex flex-col items-center gap-3 rounded-card bg-surface p-5 text-center shadow-card"
    >
      <Flinki pose="cheer" size={72} />
      <h2 className="text-xl font-extrabold">{t('uben.resumeTitle')}</h2>
      <p className="text-muted">{t('uben.resumeHint', { i, n: point.n })}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          data-testid="resume-continue"
          className="press rounded-2xl bg-accent px-5 py-3 font-black text-white"
          onClick={onContinue}
        >
          {t('uben.resumeContinue', { i })}
        </button>
        <button
          type="button"
          data-testid="resume-restart"
          className="press-soft rounded-2xl border-2 border-field-border bg-surface px-5 py-3 font-black"
          onClick={onRestart}
        >
          {t('uben.resumeRestart')}
        </button>
      </div>
    </section>
  );
}
