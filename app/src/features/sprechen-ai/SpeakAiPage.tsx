import photos from 'virtual:photos';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { sprechen } from '../../content/sprechen';
import { cryptoInt } from '../../lib/random';
import {
  ApiError,
  type ApiErrorCode,
  consent,
  history,
  isolate,
  MIN_SECONDS,
  type SpeakResult,
  type SpeakTask,
  submitSpeech,
} from './api';
import { recorderSupported, useRecorder } from './useRecorder';

const pick = <T,>(list: T[]): T | undefined => list[cryptoInt(list.length)];

interface Prompt {
  teil: 1 | 2;
  title: string;
  task: SpeakTask;
  extra?: string;
  photo?: string;
  questions?: string[];
}

function newPrompt(teil: 1 | 2): Prompt {
  if (teil === 1) {
    const q = pick(sprechen.teil1.zusatzfragen);
    return {
      teil,
      title: 'Teil 1',
      task: { teil, points: sprechen.teil1.leitpunkte.map((p) => ({ id: p.id, text: p.text })) },
      extra: q?.text,
    };
  }
  const themen = sprechen.teil2.themen.filter((x) => photos.manifest[x.photoSet]?.files.length);
  const th = pick(themen) ?? sprechen.teil2.themen[0];
  const file = th ? pick(photos.manifest[th.photoSet]?.files ?? []) : undefined;
  return {
    teil,
    title: th ? `Teil 2 · ${th.title}` : 'Teil 2',
    task: {
      teil,
      topic: th?.title,
      points: [
        {
          id: 'describe',
          text: 'Das Foto beschreiben: Was sehen Sie? Welche Situation zeigt das Bild?',
        },
        { id: 'experience', text: 'Über eigene Erfahrungen zum Thema sprechen' },
      ],
    },
    photo: th && file ? `${import.meta.env.BASE_URL}images/${th.photoSet}/${file}` : undefined,
    questions: th?.fragen,
  };
}

export function SpeakAiHub() {
  const { t } = useTranslation();
  const [teil, setTeil] = useState<1 | 2 | null>(null);
  return (
    <main className="mx-auto max-w-3xl p-6">
      <Link to="/sprechen" className="text-muted">
        ← {t('sprechen.title')}
      </Link>
      <h1 className="my-4 text-3xl font-extrabold">{t('spa.title')}</h1>
      <p className="mb-2 text-muted">{t('spa.intro')}</p>
      <p className="mb-6 rounded-card bg-accent-soft p-3 text-sm font-bold">
        {t('spa.disclaimer')}
      </p>
      {teil === null ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {([1, 2] as const).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setTeil(n)}
              className="press-soft rounded-[1.25rem] border-2 border-field-border bg-surface p-5 text-start"
            >
              <h2 className="text-2xl font-bold">{t('sprechen.part', { n })}</h2>
              <p className="text-muted">{t(`sprechen.teil${n}` as const)}</p>
            </button>
          ))}
          <p className="text-sm text-muted sm:col-span-2">{t('spa.noTeil3')}</p>
        </div>
      ) : (
        <Session key={teil} teil={teil} onBack={() => setTeil(null)} />
      )}
      <HistoryList />
    </main>
  );
}

function Consent({ onYes, onNo }: { onYes: () => void; onNo: () => void }) {
  const { t } = useTranslation();
  return (
    <section className="rounded-card border-2 border-accent bg-surface p-5 shadow-card">
      <h2 className="mb-2 text-heading font-extrabold">{t('spa.consent.title')}</h2>
      <ul className="mb-4 list-disc ps-5">
        {(['sent', 'notStored', 'result', 'provider', 'revoke'] as const).map((k) => (
          <li key={k}>{t(`spa.consent.${k}` as const)}</li>
        ))}
      </ul>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onYes}
          className="press rounded-2xl bg-accent px-5 py-2.5 font-black text-white"
        >
          {t('spa.consent.yes')}
        </button>
        <button
          type="button"
          onClick={onNo}
          className="rounded-button border border-field-border bg-surface px-4 py-2.5 font-bold"
        >
          {t('spa.consent.no')}
        </button>
      </div>
    </section>
  );
}

function Session({ teil, onBack }: { teil: 1 | 2; onBack: () => void }) {
  const { t, i18n } = useTranslation();
  const [prompt, setPrompt] = useState(() => newPrompt(teil));
  const [agreed, setAgreed] = useState(consent.given());
  const [asking, setAsking] = useState(false);
  const rec = useRecorder();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiErrorCode | null>(null);
  const [errDetail, setErrDetail] = useState('');
  const [result, setResult] = useState<SpeakResult | null>(null);

  const record = () => {
    if (!agreed) return setAsking(true);
    setErr(null);
    setResult(null);
    void rec.start();
  };
  const send = async () => {
    if (!rec.blob) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await submitSpeech(rec.blob, rec.seconds, i18n.language, prompt.task);
      setResult(r);
      history.add({ at: new Date().toISOString(), teil, title: prompt.title, result: r });
    } catch (e) {
      setErr(e instanceof ApiError ? e.code : 'ai-failed');
      setErrDetail(e instanceof ApiError ? (e.detail ?? '') : '');
    } finally {
      setBusy(false);
    }
  };
  const again = () => {
    rec.reset();
    setResult(null);
    setErr(null);
    setPrompt(newPrompt(teil));
  };

  if (!recorderSupported())
    return (
      <p className="rounded-card bg-surface p-6 text-muted shadow-card">{t('spa.unsupported')}</p>
    );
  const tooShort = rec.state === 'done' && rec.seconds < MIN_SECONDS;

  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={onBack} className="self-start text-muted">
        ← {t('sprechen.part', { n: teil })}
      </button>
      {/* learning content: always German, left to right */}
      <section lang="de" dir="ltr" className="rounded-card bg-surface p-4 shadow-card">
        <h2 className="mb-2 text-heading font-extrabold">{prompt.title}</h2>
        {prompt.photo && <img src={prompt.photo} alt="" className="mb-3 max-h-72 rounded-card" />}
        <ul className="grid gap-2 sm:grid-cols-2">
          {(teil === 1 ? prompt.task.points : []).map((p) => (
            <li key={p.id} className="rounded-card bg-accent-soft p-3 font-extrabold">
              {p.text}
            </li>
          ))}
        </ul>
        {prompt.extra && <p className="mt-3 font-bold">{prompt.extra}</p>}
        {teil === 2 && (
          <ul className="list-disc ps-5">
            {prompt.task.points.map((p) => (
              <li key={p.id}>{p.text}</li>
            ))}
            {prompt.questions?.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        )}
      </section>

      {asking && !agreed && (
        <Consent
          onYes={() => {
            consent.give();
            setAgreed(true);
            setAsking(false);
          }}
          onNo={() => setAsking(false)}
        />
      )}

      {!result && (
        <div className="flex flex-col items-start gap-3">
          <p className="text-display font-black tabular-nums" dir="ltr" aria-live="off">
            {Math.floor(rec.seconds / 60)}:{String(rec.seconds % 60).padStart(2, '0')}
          </p>
          {rec.state === 'denied' && <p className="font-bold text-bad">{t('spa.err.denied')}</p>}
          <div className="flex flex-wrap gap-3">
            {rec.state !== 'recording' && (
              <button
                type="button"
                onClick={record}
                disabled={busy}
                className="press rounded-2xl bg-accent px-6 py-3 text-lead font-black text-white"
              >
                🎙 {rec.state === 'done' ? t('spa.again') : t('spa.start')}
              </button>
            )}
            {rec.state === 'recording' && (
              <button
                type="button"
                onClick={rec.stop}
                className="press rounded-2xl bg-bad px-6 py-3 text-lead font-black text-white"
              >
                ⏹ {t('spa.stop')}
              </button>
            )}
            {rec.state === 'done' && (
              <button
                type="button"
                onClick={send}
                disabled={busy || tooShort || !navigator.onLine}
                className="press rounded-2xl bg-good px-6 py-3 text-lead font-black text-white disabled:opacity-50"
              >
                {busy ? t('spa.checking') : t('spa.send')}
              </button>
            )}
          </div>
          {rec.state === 'recording' && <p className="text-muted">{t('spa.recording')}</p>}
          {rec.url && (
            // biome-ignore lint/a11y/useMediaCaption: the learner's own recording, no captions exist
            <audio controls src={rec.url} className="w-full max-w-md" />
          )}
          {tooShort && <p className="font-bold text-bad">{t('spa.err.too-short')}</p>}
          {rec.state === 'done' && !navigator.onLine && (
            <p className="text-muted">{t('spa.needInternet')}</p>
          )}
          {err && (
            <p className="font-bold text-bad" role="alert">
              {t(`spa.err.${err}` as const)}
            </p>
          )}
          {err === 'ai-failed' && errDetail && (
            <p className="text-xs text-muted" dir="ltr" lang="en">
              {errDetail}
            </p>
          )}
        </div>
      )}

      {result && (
        <>
          <ResultView r={result} points={prompt.task.points} />
          <button
            type="button"
            onClick={again}
            className="press self-start rounded-2xl bg-accent px-6 py-3 font-black text-white"
          >
            {t('spa.next')}
          </button>
        </>
      )}
    </div>
  );
}

const LEVEL: Record<string, string> = { 'below-a2': '< A2', a2: 'A2', b1: 'B1' };

export function ResultView({
  r,
  points,
}: {
  r: SpeakResult;
  points?: { id: string; text: string }[];
}) {
  const { t, i18n } = useTranslation();
  const rtl = i18n.language === 'ar';
  const wrap = (s: string) => (rtl ? isolate(s) : s);
  const label = useMemo(() => new Map(points?.map((p) => [p.id, p.text])), [points]);
  const a = r.analysis;
  return (
    <section className="flex flex-col gap-4">
      <p className="rounded-card bg-accent-soft p-3 text-sm font-bold">{t('spa.disclaimer')}</p>
      <div className="rounded-card bg-surface p-4 shadow-card">
        <h3 className="mb-1 font-extrabold">{t('spa.transcript')}</h3>
        <p lang="de" dir="ltr">
          {r.transcript}
        </p>
        <p className="mt-2 text-sm text-muted">{t('spa.pace', { n: r.wordsPerMinute })}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {(['task', 'vocabulary', 'correctness', 'fluency'] as const).map((k) => (
          <li key={k} className="rounded-card bg-surface p-4 shadow-card">
            <p className="font-extrabold">
              {t(`spa.c.${k}` as const)}: <span dir="ltr">{LEVEL[a.criteria[k].level]}</span>
            </p>
            <p className="text-sm">{a.criteria[k].note}</p>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">{t('spa.noPronunciation')}</p>
      <div className="rounded-card bg-surface p-4 shadow-card">
        <h3 className="mb-1 font-extrabold">{t('spa.points')}</h3>
        <ul>
          {a.points.map((p) => (
            <li key={p.id}>
              {p.status === 'yes' ? '✅' : p.status === 'partly' ? '🟡' : '❌'}{' '}
              <span lang="de" dir="ltr">
                {label.get(p.id) ?? p.id}
              </span>{' '}
              — {p.note}
            </li>
          ))}
        </ul>
      </div>
      {a.errors.length > 0 && (
        <div className="rounded-card bg-surface p-4 shadow-card">
          <h3 className="mb-1 font-extrabold">{t('spa.errors')}</h3>
          <ul className="flex flex-col gap-2">
            {a.errors.map((e) => (
              <li key={e.fragment}>
                <span lang="de" dir="ltr">
                  {wrap(`„${e.fragment}“ → „${e.correction}“`)}
                </span>
                <br />
                <span className="text-sm">{e.explanation}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-muted">{t('spa.cleaned')}</p>
        </div>
      )}
      <p className="rounded-card border-2 border-accent p-3 font-bold">💡 {a.tip}</p>
      <p className="text-sm text-muted">{t('spa.remaining', { n: r.remaining })}</p>
    </section>
  );
}

function HistoryList() {
  const { t } = useTranslation();
  const [open, setOpen] = useState<number | null>(null);
  const list = history.list();
  if (!list.length) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-heading font-extrabold">{t('spa.history')}</h2>
      <ul className="flex flex-col gap-2">
        {list.map((h, i) => (
          <li key={h.at}>
            <button
              type="button"
              onClick={() => setOpen(open === i ? null : i)}
              className="w-full rounded-card bg-surface p-3 text-start shadow-card"
            >
              <span lang="de" dir="ltr">
                {h.title}
              </span>{' '}
              · {new Date(h.at).toLocaleString()}
            </button>
            {open === i && <ResultView r={h.result} />}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => {
          consent.reset();
          setOpen(null);
        }}
        className="mt-4 text-sm underline"
      >
        {t('spa.consent.reset')}
      </button>
    </section>
  );
}
