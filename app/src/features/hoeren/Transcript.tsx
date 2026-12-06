import { useTranslation } from 'react-i18next';
import type { Track } from '../../content/hoeren';

/** LH-04: the transcript, German, always left to right. */
export function Transcript({ track }: { track: Track }) {
  const { t } = useTranslation();
  return (
    <details
      open
      className="rounded-card bg-surface p-3 shadow-card"
      data-testid={`transcript-${track.id}`}
    >
      <summary className="cursor-pointer font-bold">{t('hoeren.transcript')}</summary>
      <div lang="de" dir="ltr" className="mt-2 grid gap-1 text-start">
        {track.lines.map((l, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static lines
          <p key={i}>
            {Object.keys(track.speakers).length > 1 || track.lines.length > 1 ? (
              <b>{track.speakers[l.who]?.name}: </b>
            ) : null}
            {l.text}
          </p>
        ))}
      </div>
      {!track.transcriptReviewed && (
        <p className="mt-2 text-sm text-muted">{t('hoeren.transcriptUnreviewed')}</p>
      )}
    </details>
  );
}
