import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  aufgaben,
  type RedemittelGroup,
  redemittel,
  type SchreibenAufgabe,
  TASK_TEXT,
} from '../../content/schreiben';
import { cryptoInt } from '../../lib/random';
import {
  ApiError,
  type ApiErrorCode,
  type CheckResult,
  CRITERIA,
  checkLetter,
  consent,
  drafts,
  history,
  isolate,
  MAX_CHARS,
  MIN_WORDS,
  wordCount,
} from './api';

const LEVEL: Record<string, string> = { 'below-a2': '< A2', a2: 'A2', b1: 'B1' };
const GROUPS: RedemittelGroup[] = ['anrede', 'einleitung', 'bitte', 'entschuldigung', 'schluss'];
const EXAM_SECONDS = 30 * 60;

/** SCH-02.1: two random tasks to choose from, as in the exam. */
function twoRandom(): SchreibenAufgabe[] {
  const pool = [...aufgaben];
  const out: SchreibenAufgabe[] = [];
  while (out.length < 2 && pool.length) {
    const [x] = pool.splice(cryptoInt(pool.length), 1);
    if (x) out.push(x);
  }
  return out;
}

export function SchreibenHub() {
  const { t } = useTranslation();
  const [choice] = useState(twoRandom);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<SchreibenAufgabe | null>(null);
  if (open) return <Writer a={open} onBack={() => setOpen(null)} />;
  const list = all ? aufgaben : choice;
  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-6">
      <Link to="/" className="text-muted">
        ← {t('nav.home')}
      </Link>
      <h1 className="my-4 text-3xl font-extrabold">{t('sch.title')}</h1>
      <p className="mb-4 text-muted">{t('sch.intro')}</p>
      <p className="mb-2 font-bold">{all ? t('sch.allTasks') : t('sch.chooseOne')}</p>
      <ul className="flex flex-col gap-3">
        {list.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              onClick={() => setOpen(a)}
              className="press-soft w-full rounded-[1.25rem] border-2 border-field-border bg-surface p-4 text-start"
            >
              <span lang="de" dir="ltr" className="block text-xl font-bold">
                {a.title}
              </span>
              <span lang="de" dir="ltr" className="block text-sm text-muted">
                {a.situation}
              </span>
              {!a.reviewed && (
                <span className="mt-1 inline-block rounded-full bg-accent-soft px-2 text-xs font-bold">
                  {t('sch.unreviewed')}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setAll(!all)} className="mt-3 text-sm underline">
        {all ? t('sch.showTwo') : t('sch.showAll')}
      </button>
      <HistoryList />
    </main>
  );
}

function Consent({ onYes, onNo }: { onYes: () => void; onNo: () => void }) {
  const { t } = useTranslation();
  return (
    <section className="rounded-card border-2 border-accent bg-surface p-5 shadow-card">
      <h2 className="mb-2 text-heading font-extrabold">{t('sch.consent.title')}</h2>
      <ul className="mb-4 list-disc ps-5">
        {(['sent', 'notStored', 'result', 'provider', 'revoke'] as const).map((k) => (
          <li key={k}>{t(`sch.consent.${k}` as const)}</li>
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

function useCountdown(on: boolean) {
  const [left, setLeft] = useState(EXAM_SECONDS);
  useEffect(() => {
    if (!on) return setLeft(EXAM_SECONDS);
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [on]);
  useEffect(() => {
    if (on && left === 0) navigator.vibrate?.(400);
  }, [on, left]);
  return left;
}

function Writer({ a, onBack }: { a: SchreibenAufgabe; onBack: () => void }) {
  const { t, i18n } = useTranslation();
  const [text, setText] = useState(() => drafts.get(a.id));
  const [timer, setTimer] = useState(false);
  const left = useCountdown(timer);
  const [showRm, setShowRm] = useState(false);
  const [agreed, setAgreed] = useState(consent.given());
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiErrorCode | null>(null);
  const [errDetail, setErrDetail] = useState('');
  const [result, setResult] = useState<CheckResult | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(navigator.onLine);
    window.addEventListener('online', up);
    window.addEventListener('offline', up);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', up);
    };
  }, []);

  const words = wordCount(text);
  const edit = (v: string) => {
    setText(v);
    drafts.set(a.id, v);
    setResult(null);
  };
  const send = async () => {
    if (!agreed) return setAsking(true);
    setBusy(true);
    setErr(null);
    try {
      const r = await checkLetter(a, text, i18n.language);
      setResult(r);
      history.add({ at: new Date().toISOString(), taskId: a.id, title: a.title, text, result: r });
    } catch (e) {
      setErr(e instanceof ApiError ? e.code : 'ai-failed');
      setErrDetail(e instanceof ApiError ? (e.detail ?? '') : '');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <button type="button" onClick={onBack} className="self-start text-muted">
        ← {t('sch.title')}
      </button>
      {/* learning content: always German, left to right */}
      <section lang="de" dir="ltr" className="rounded-card bg-surface p-4 shadow-card">
        <h2 className="mb-1 text-heading font-extrabold">{a.title}</h2>
        <p className="mb-3">{a.situation}</p>
        <p className="mb-1 font-bold">{TASK_TEXT.points}</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {a.leitpunkte.map((p) => (
            <li key={p} className="rounded-card bg-accent-soft p-3 font-extrabold">
              {p}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm">{TASK_TEXT.reminder}</p>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setShowRm(!showRm)}
          className="rounded-button border border-field-border bg-surface px-4 py-2 font-bold"
        >
          {t('sch.redemittel')}
        </button>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={timer} onChange={(e) => setTimer(e.target.checked)} />
          {t('sch.timer')}
        </label>
        {timer && (
          <span
            dir="ltr"
            className={`text-lead font-black tabular-nums ${left === 0 ? 'text-bad' : ''}`}
          >
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
          </span>
        )}
        {timer && left === 0 && <span className="font-bold text-bad">{t('sch.timeUp')}</span>}
      </div>

      {showRm && (
        <section lang="de" dir="ltr" className="rounded-card bg-surface p-4 shadow-card">
          {GROUPS.map((g) => (
            <div key={g} className="mb-2">
              <p className="text-sm font-bold text-muted">{TASK_TEXT.groups[g]}</p>
              <ul className="list-disc ps-5">
                {redemittel[a.register][g].map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      <textarea
        lang="de"
        dir="ltr"
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="sentences"
        value={text}
        maxLength={MAX_CHARS}
        onChange={(e) => edit(e.target.value)}
        rows={12}
        aria-label={t('sch.yourLetter')}
        className="w-full rounded-card border-2 border-field-border bg-surface p-3 text-lead"
      />
      <p className="text-sm text-muted">{t('sch.words', { n: words })}</p>

      {asking && !agreed && (
        <Consent
          onYes={() => {
            consent.give();
            setAgreed(true);
            setAsking(false);
            void send();
          }}
          onNo={() => setAsking(false)}
        />
      )}

      {!result && (
        <div className="flex flex-col items-start gap-2">
          <button
            type="button"
            onClick={send}
            disabled={busy || !online || words < MIN_WORDS}
            className="press rounded-2xl bg-good px-6 py-3 text-lead font-black text-white disabled:opacity-50"
          >
            {busy ? t('sch.checking') : t('sch.check')}
          </button>
          {!online && <p className="text-muted">{t('sch.needInternet')}</p>}
          {online && words < MIN_WORDS && (
            <p className="text-muted">{t('sch.minWords', { n: MIN_WORDS })}</p>
          )}
          {err && (
            <p className="font-bold text-bad" role="alert">
              {t(`sch.err.${err}` as const)}
            </p>
          )}
          {err === 'ai-failed' && errDetail && (
            <p className="text-xs text-muted" dir="ltr" lang="en">
              {errDetail}
            </p>
          )}
        </div>
      )}
      {result && <ResultView r={result} />}
    </main>
  );
}

export function ResultView({ r }: { r: CheckResult }) {
  const { t, i18n } = useTranslation();
  const wrap = (s: string) => (i18n.language === 'ar' ? isolate(s) : s);
  return (
    <section className="flex flex-col gap-4">
      <p className="rounded-card bg-accent-soft p-3 text-sm font-bold">{t('sch.disclaimer')}</p>
      <p className="rounded-card bg-surface p-4 text-2xl font-black shadow-card">
        {t('sch.overall')}: <span dir="ltr">{LEVEL[r.overall]}</span>
      </p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {CRITERIA.map((k) => (
          <li key={k} className="rounded-card bg-surface p-4 shadow-card">
            <p className="font-extrabold">
              {t(`sch.c.${k}` as const)}: <span dir="ltr">{LEVEL[r.criteria[k].level]}</span>
            </p>
            <p className="text-sm">{r.criteria[k].comment}</p>
          </li>
        ))}
      </ul>
      <div className="rounded-card bg-surface p-4 shadow-card">
        <h3 className="mb-1 font-extrabold">{t('sch.points')}</h3>
        <ul>
          {r.leitpunkte.map((p) => (
            <li key={p.point}>
              {p.status === 'yes' ? '✅' : p.status === 'partly' ? '🟡' : '❌'}{' '}
              <span lang="de" dir="ltr">
                {p.point}
              </span>{' '}
              — {p.comment}
            </li>
          ))}
        </ul>
      </div>
      {r.errors.length > 0 && (
        <div className="rounded-card bg-surface p-4 shadow-card">
          <h3 className="mb-1 font-extrabold">{t('sch.errors')}</h3>
          <ul className="flex flex-col gap-2">
            {r.errors.map((e) => (
              <li key={`${e.original}|${e.correction}`}>
                <span lang="de" dir="ltr">
                  {wrap(`„${e.original}“ → „${e.correction}“`)}
                </span>
                <br />
                <span className="text-sm">{e.explanation}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {r.tip && <p className="rounded-card border-2 border-accent p-3 font-bold">💡 {r.tip}</p>}
      <p className="text-sm text-muted">{t('sch.remaining', { n: r.remaining })}</p>
    </section>
  );
}

function HistoryList() {
  const { t } = useTranslation();
  const [open, setOpen] = useState<number | null>(null);
  const list = useMemo(() => history.list(), []);
  if (!list.length) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-heading font-extrabold">{t('sch.history')}</h2>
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
              · <span dir="ltr">{LEVEL[h.result.overall]}</span> · {new Date(h.at).toLocaleString()}
            </button>
            {open === i && (
              <div className="mt-2 flex flex-col gap-3">
                <p
                  lang="de"
                  dir="ltr"
                  className="rounded-card bg-surface p-3 whitespace-pre-wrap shadow-card"
                >
                  {h.text}
                </p>
                <ResultView r={h.result} />
              </div>
            )}
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => consent.reset()} className="mt-4 text-sm underline">
        {t('spa.consent.reset')}
      </button>
    </section>
  );
}
