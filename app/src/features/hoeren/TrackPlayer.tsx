import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Flinki } from '../../components/mascot/Flinki';
import { isNewVoice, type TrackSource, trackSource } from './audio';

interface Props {
  trackId: string;
  /** ueben: pause, seek, speed. pruefung: one play, no pause, no seeking. */
  mode: 'ueben' | 'pruefung';
  /** exam: this track has already been started once */
  used?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const btn =
  'rounded-button border border-field-border bg-surface px-3 py-2 font-bold disabled:opacity-50';

/** LH-03: the player for one track. */
export function TrackPlayer({ trackId, mode, used = false, onStart, onEnd }: Props) {
  const { t } = useTranslation();
  const ref = useRef<HTMLAudioElement>(null);
  const [src, setSrc] = useState<TrackSource | 'loading'>('loading');
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [slow, setSlow] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [newVoice, setNewVoice] = useState(false);

  useEffect(() => {
    let url: string | null = null;
    let live = true;
    void trackSource(trackId).then((s) => {
      if (!live) return;
      if (s?.fromCache) url = s.url;
      setSrc(s);
    });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [trackId]);

  useEffect(() => {
    let live = true;
    void isNewVoice(trackId).then((v) => live && setNewVoice(v));
    return () => {
      live = false;
    };
  }, [trackId]);

  if (src === 'loading')
    return (
      <p className="flex items-center gap-2 text-sm text-muted">
        <Flinki pose="waiting" size={28} />
        {t('hoeren.loading')}
      </p>
    );
  if (!src || failed)
    return (
      <p
        role="alert"
        data-testid="audio-missing"
        className="rounded-button bg-again-bg p-3 text-again"
      >
        {typeof navigator !== 'undefined' && navigator.onLine === false
          ? t('hoeren.offlineMissing')
          : t('hoeren.missing')}
      </p>
    );

  const el = () => ref.current;
  const exam = mode === 'pruefung';
  const play = () => {
    const a = el();
    if (!a) return;
    if (exam && used && !playing) return;
    if (!playing && !exam) void a.play();
    else if (!playing) {
      onStart?.();
      void a.play();
    }
  };
  const seek = (d: number) => {
    const a = el();
    if (a) a.currentTime = Math.max(0, Math.min(a.duration || 0, a.currentTime + d));
  };

  return (
    <div
      className="flex flex-col gap-2 rounded-card bg-accent-soft p-3"
      data-testid={`player-${trackId}`}
    >
      {newVoice && (
        <p data-testid="new-voice" className="text-xs font-bold text-accent">
          🆕 {t('hoeren.newVoice')}
        </p>
      )}
      {/* biome-ignore lint/a11y/useMediaCaption: the transcript is shown after the task (LH-04) */}
      <audio
        ref={ref}
        src={src.url}
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
        onEnded={() => {
          setPlaying(false);
          setEnded(true);
          onEnd?.();
        }}
        onError={() => setFailed(true)}
      />
      <div className="flex flex-wrap items-center gap-2" dir="ltr">
        {exam ? (
          <button
            type="button"
            data-testid="play"
            className="press rounded-2xl bg-accent px-4 py-2 font-black text-white disabled:opacity-50"
            disabled={used || playing}
            onClick={play}
          >
            {playing ? t('hoeren.playing') : used ? t('hoeren.played') : `▶ ${t('hoeren.play')}`}
          </button>
        ) : (
          <>
            <button
              type="button"
              data-testid="play"
              className="press rounded-2xl bg-accent px-4 py-2 font-black text-white"
              onClick={() => (playing ? el()?.pause() : play())}
            >
              {playing ? `⏸ ${t('hoeren.pause')}` : `▶ ${t('hoeren.play')}`}
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => seek(-10)}
              aria-label={t('hoeren.back10')}
            >
              ⟲ 10
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => seek(10)}
              aria-label={t('hoeren.fwd10')}
            >
              10 ⟳
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => {
                seek(-1e9);
                void el()?.play();
              }}
            >
              ↺ {t('hoeren.restart')}
            </button>
            <button
              type="button"
              data-testid="speed"
              aria-pressed={slow}
              className={`${btn} ${slow ? 'border-accent bg-accent-soft' : ''}`}
              onClick={() => {
                const a = el();
                if (a) a.playbackRate = slow ? 1 : 0.75;
                setSlow(!slow);
              }}
            >
              0.75×
            </button>
          </>
        )}
        <span className="tabular-nums text-sm text-muted">
          {mmss(time)} / {dur ? mmss(dur) : '–:––'}
        </span>
      </div>
      {mode === 'ueben' ? (
        <input
          type="range"
          dir="ltr"
          min={0}
          max={dur || 1}
          step={0.1}
          value={time}
          aria-label={t('hoeren.seek')}
          onChange={(e) => {
            const a = el();
            if (a) a.currentTime = Number(e.target.value);
          }}
        />
      ) : (
        <progress dir="ltr" className="w-full" max={dur || 1} value={time} />
      )}
      {exam && ended && <p className="text-sm text-muted">{t('hoeren.playedOnce')}</p>}
    </div>
  );
}
