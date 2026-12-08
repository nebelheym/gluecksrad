/** LSN-02: one view per exercise type. Each reports its result once; the runner shows feedback. */

import { Fragment, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Gloss } from '../../components/Gloss';
import { GAP } from '../../content/lessons/types';
import { cryptoInt } from '../../lib/random';
import { checkGaps, checkText, isCorrect, joinAnswer, loose, overall, type Verdict } from './check';
import { type Ref, type Step, shuffle } from './session';

export interface StepResult {
  verdict: Verdict;
  /** One log row per ref. */
  rows: { ref: Ref; answer: string; correct: boolean }[];
  /** Shown as "correct answer" when not right. */
  solution: string;
}

interface Props<S extends Step> {
  step: S;
  /** null while answering */
  result: StepResult | null;
  onResult: (r: StepResult) => void;
}

const chip = 'rounded-xl border-2 px-3 py-2 text-lg font-extrabold';
const primary = 'press rounded-2xl bg-accent px-5 py-3 text-lg font-black text-white';
const tone = (v: Verdict | undefined) =>
  v === undefined
    ? 'border-field-border bg-surface'
    : v === 'wrong'
      ? 'border-again bg-again-bg text-again'
      : 'border-good bg-good-bg text-good';

/** ä ö ü ß for phones without a German keyboard (LSN-02.4). */
function UmlautBar({ onKey }: { onKey: (k: string) => void }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2" lang="de" dir="ltr" data-testid="umlauts">
      {['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'].map((k) => (
        <button
          key={k}
          type="button"
          // keep focus in the input
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onKey(k)}
          className="press-soft min-w-11 rounded-xl border-2 border-field-border bg-surface px-3 py-2 text-lg font-extrabold"
        >
          {k}
        </button>
      ))}
    </div>
  );
}

const noFix = {
  autoCapitalize: 'off',
  autoCorrect: 'off',
  autoComplete: 'off',
  spellCheck: false,
} as const;

function insertAt(
  el: HTMLInputElement | HTMLTextAreaElement | null,
  k: string,
  set: (v: string) => void,
) {
  if (!el) return;
  const s = el.selectionStart ?? el.value.length;
  const e = el.selectionEnd ?? el.value.length;
  const v = el.value.slice(0, s) + k + el.value.slice(e);
  set(v);
  requestAnimationFrame(() => {
    el.focus();
    el.setSelectionRange(s + k.length, s + k.length);
  });
}

export function ChoiceStep({ step, result, onResult }: Props<Extract<Step, { kind: 'choice' }>>) {
  const { item, ref } = step;
  const order = useMemo(
    () =>
      shuffle(
        item.options.map((_, i) => i),
        cryptoInt,
      ),
    [item],
  );
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <>
      <p
        lang="de"
        dir="ltr"
        className="mb-4 text-start text-2xl font-extrabold"
        data-testid="qtext"
      >
        <Gloss text={item.text} />
      </p>
      <div className="grid gap-2" lang="de" dir="ltr">
        {order.map((orig, pos) => {
          const right = orig + 1 === item.correct;
          const state = !result
            ? 'press-soft border-field-border bg-surface'
            : right
              ? 'ring-good border-good bg-good-bg text-good'
              : picked === orig
                ? 'wiggle border-again bg-again-bg text-again'
                : 'border-field-border bg-surface opacity-60';
          return (
            <button
              key={orig}
              type="button"
              disabled={!!result}
              data-testid={`opt-${pos}`}
              className={`rounded-2xl border-2 px-4 py-3 text-start text-lg font-extrabold ${state}`}
              onClick={() => {
                setPicked(orig);
                const ok = orig + 1 === item.correct;
                onResult({
                  verdict: ok ? 'right' : 'wrong',
                  rows: [{ ref, answer: String(orig + 1), correct: ok }],
                  solution: item.options[item.correct - 1] ?? '',
                });
              }}
            >
              {item.options[orig]}
            </button>
          );
        })}
      </div>
    </>
  );
}

/** gap_bank and gap_free: a sentence with slots. */
export function GapStep({
  step,
  result,
  onResult,
}: Props<Extract<Step, { kind: 'gap_bank' | 'gap_free' }>>) {
  const { t } = useTranslation();
  const { item, ref, exercise } = step;
  const parts = item.text.split(GAP);
  const n = item.answers.length;
  const [vals, setVals] = useState<string[]>(() => Array(n).fill(''));
  const [active, setActive] = useState(0);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const bank = useMemo(
    () => (exercise.type === 'gap_bank' ? shuffle(exercise.bank, cryptoInt) : []),
    [exercise],
  );
  const verdicts = result ? checkGaps(vals, item.answers) : null;
  const setAt = (i: number, v: string) => setVals((a) => a.map((x, j) => (j === i ? v : x)));
  const submit = () => {
    const vs = checkGaps(vals, item.answers);
    const v = overall(vs);
    onResult({
      verdict: v,
      rows: [{ ref, answer: joinAnswer(vals), correct: isCorrect(v) }],
      solution: item.answers.map((a) => a[0]).join(' … '),
    });
  };
  const bankMode = step.kind === 'gap_bank';
  return (
    <>
      <p
        lang="de"
        dir="ltr"
        className="mb-4 text-start text-2xl font-extrabold leading-loose"
        data-testid="qtext"
      >
        {parts.map((p, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static sentence parts
          <Fragment key={i}>
            {p}
            {i < n &&
              (bankMode ? (
                <button
                  type="button"
                  disabled={!!result}
                  data-testid={`gap-${i}`}
                  onClick={() => {
                    setActive(i);
                    if (vals[i]) setAt(i, '');
                  }}
                  className={`mx-1 inline-block min-w-20 rounded-xl border-2 border-dashed px-2 align-middle ${
                    verdicts
                      ? tone(verdicts[i])
                      : i === active
                        ? 'border-accent'
                        : 'border-field-border'
                  }`}
                >
                  {vals[i] || ' '}
                </button>
              ) : (
                <input
                  ref={(el) => {
                    inputs.current[i] = el;
                  }}
                  {...noFix}
                  value={vals[i]}
                  disabled={!!result}
                  data-testid={`gap-${i}`}
                  aria-label={t('lsn.gap', { i: i + 1 })}
                  onFocus={() => setActive(i)}
                  onChange={(e) => setAt(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && vals.every((v) => v.trim())) submit();
                  }}
                  size={Math.max(3, (item.answers[i]?.[0]?.length ?? 4) + 2)}
                  className={`mx-1 inline-block rounded-xl border-2 px-2 py-0.5 align-middle ${tone(verdicts?.[i])}`}
                />
              ))}
          </Fragment>
        ))}
      </p>
      {item.hint && (
        <p lang="de" dir="ltr" className="-mt-2 mb-3 text-start text-muted">
          {item.hint}
        </p>
      )}
      {!result && bankMode && (
        <div className="flex flex-wrap gap-2" lang="de" dir="ltr" data-testid="bank">
          {bank.map((w) => (
            <button
              key={w}
              type="button"
              className={`press-soft ${chip} border-field-border bg-surface`}
              onClick={() => {
                setAt(active, w);
                const next = vals.findIndex((v, j) => j !== active && !v);
                if (next >= 0) setActive(next);
              }}
            >
              {w}
            </button>
          ))}
        </div>
      )}
      {!result && !bankMode && (
        <UmlautBar
          onKey={(k) => insertAt(inputs.current[active] ?? null, k, (v) => setAt(active, v))}
        />
      )}
      {!result && (
        <button
          type="button"
          className={`${primary} mt-4`}
          disabled={vals.some((v) => !v.trim())}
          data-testid="check"
          onClick={submit}
        >
          {t('lsn.check')}
        </button>
      )}
    </>
  );
}

export function TransformStep({
  step,
  result,
  onResult,
}: Props<Extract<Step, { kind: 'transform' }>>) {
  const { t } = useTranslation();
  const { item, ref } = step;
  const [val, setVal] = useState('');
  const box = useRef<HTMLTextAreaElement | null>(null);
  const submit = () => {
    const v = checkText(val, item.answers);
    onResult({
      verdict: v,
      rows: [{ ref, answer: val.trim(), correct: isCorrect(v) }],
      solution: item.answers[0] ?? '',
    });
  };
  return (
    <>
      <p
        lang="de"
        dir="ltr"
        className="mb-2 text-start text-2xl font-extrabold"
        data-testid="qtext"
      >
        {item.text}
      </p>
      {item.cue && (
        <p lang="de" dir="ltr" className="mb-3 text-start">
          <span className="rounded-full bg-accent-soft px-3 py-1 font-black text-accent">
            {item.cue}
          </span>
        </p>
      )}
      <textarea
        ref={box}
        {...noFix}
        lang="de"
        dir="ltr"
        rows={2}
        value={val}
        disabled={!!result}
        data-testid="answer"
        aria-label={t('lsn.yourSentence')}
        onChange={(e) => setVal(e.target.value)}
        className={`w-full rounded-2xl border-2 p-3 text-start text-lg font-bold ${tone(result?.verdict)}`}
      />
      {!result && (
        <>
          <UmlautBar onKey={(k) => insertAt(box.current, k, setVal)} />
          <button
            type="button"
            className={`${primary} mt-4`}
            disabled={!val.trim()}
            data-testid="check"
            onClick={submit}
          >
            {t('lsn.check')}
          </button>
        </>
      )}
    </>
  );
}

export function BuildStep({ step, result, onResult }: Props<Extract<Step, { kind: 'build' }>>) {
  const { t } = useTranslation();
  const { item, ref } = step;
  // chunk indices; shuffled until it differs from the solution
  const pool = useMemo(() => {
    const idx = item.chunks.map((_, i) => i);
    let s = shuffle(idx, cryptoInt);
    for (let k = 0; k < 5 && s.every((v, i) => v === i); k++) s = shuffle(idx, cryptoInt);
    return s;
  }, [item]);
  const [built, setBuilt] = useState<number[]>([]);
  const sentence = built.map((i) => item.chunks[i]).join(' ');
  const submit = () => {
    const accepted = [item.chunks.join(' '), ...(item.answers ?? [])];
    // word order is the point: case of the first word follows the order, so compare loosely
    const ok = accepted.some((a) => loose(a) === loose(sentence));
    onResult({
      verdict: ok ? 'right' : 'wrong',
      rows: [{ ref, answer: sentence, correct: ok }],
      solution: `${item.chunks.join(' ')}.`,
    });
  };
  return (
    <>
      <div
        lang="de"
        dir="ltr"
        data-testid="built"
        className={`mb-3 flex min-h-16 flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed p-2 ${tone(result?.verdict)}`}
      >
        {built.map((ci, pos) => (
          <button
            key={ci}
            type="button"
            disabled={!!result}
            className={`${chip} border-accent bg-surface`}
            onClick={() => setBuilt((b) => b.filter((_, j) => j !== pos))}
          >
            {item.chunks[ci]}
          </button>
        ))}
      </div>
      {!result && (
        <>
          <div className="flex flex-wrap gap-2" lang="de" dir="ltr" data-testid="chunks">
            {pool
              .filter((ci) => !built.includes(ci))
              .map((ci) => (
                <button
                  key={ci}
                  type="button"
                  className={`press-soft ${chip} border-field-border bg-surface`}
                  onClick={() => setBuilt((b) => [...b, ci])}
                >
                  {item.chunks[ci]}
                </button>
              ))}
          </div>
          <button
            type="button"
            className={`${primary} mt-4`}
            disabled={built.length !== item.chunks.length}
            data-testid="check"
            onClick={submit}
          >
            {t('lsn.check')}
          </button>
        </>
      )}
    </>
  );
}

export function MatchStep({ step, result, onResult }: Props<Extract<Step, { kind: 'match' }>>) {
  const { t } = useTranslation();
  const { pairs, exercise } = step;
  const rights = useMemo(
    () =>
      shuffle(
        [
          ...pairs.map((p) => p.pair.answer),
          ...(exercise.type === 'match' ? (exercise.extra ?? []) : []),
        ],
        cryptoInt,
      ),
    [pairs, exercise],
  );
  const [sel, setSel] = useState<number | null>(0);
  const [chosen, setChosen] = useState<(string | null)[]>(() => pairs.map(() => null));
  const submit = () => {
    const rows = pairs.map((p, i) => ({
      ref: p.ref,
      answer: chosen[i] ?? '',
      correct: chosen[i] === p.pair.answer,
    }));
    const wrong = rows.filter((r) => !r.correct).length;
    onResult({
      verdict: wrong ? 'wrong' : 'right',
      rows,
      solution: '',
    });
  };
  return (
    <>
      <ol className="mb-4 grid gap-2" lang="de" dir="ltr">
        {pairs.map((p, i) => {
          const ok = result ? chosen[i] === p.pair.answer : undefined;
          return (
            <li key={p.pair.id}>
              <button
                type="button"
                disabled={!!result}
                data-testid={`left-${i}`}
                onClick={() => setSel(i)}
                className={`w-full rounded-2xl border-2 px-3 py-2 text-start text-lg font-bold ${
                  result
                    ? tone(ok ? 'right' : 'wrong')
                    : sel === i
                      ? 'border-accent bg-accent-soft'
                      : 'border-field-border bg-surface'
                }`}
              >
                <span>{p.pair.prompt}</span>
                <span className="ms-2 font-black text-accent">→ {chosen[i] ?? '…'}</span>
                {result && !ok && <span className="ms-2 block text-good">✓ {p.pair.answer}</span>}
              </button>
            </li>
          );
        })}
      </ol>
      {!result && (
        <>
          <div className="flex flex-wrap gap-2" lang="de" dir="ltr" data-testid="rights">
            {rights.map((r) => {
              const used = chosen.includes(r);
              return (
                <button
                  key={r}
                  type="button"
                  className={`press-soft ${chip} ${used ? 'border-divider bg-divider text-muted' : 'border-field-border bg-surface'}`}
                  onClick={() => {
                    if (sel === null) return;
                    const next = chosen.map((c, j) => (j === sel ? r : c === r ? null : c));
                    setChosen(next);
                    const free = next.indexOf(null);
                    setSel(free >= 0 ? free : null);
                  }}
                >
                  {r}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className={`${primary} mt-4`}
            disabled={chosen.some((c) => c === null)}
            data-testid="check"
            onClick={submit}
          >
            {t('lsn.check')}
          </button>
        </>
      )}
    </>
  );
}
