import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Dialog } from '../../components/Dialog';
import { hoerenSets } from '../../content/hoeren';
import { lesenSets } from '../../content/lesen';
import { lessons } from '../../content/lessons';
import { questionSets } from '../../content/questions';
import {
  call,
  loadTeacher,
  saveTeacher,
  type TeacherCreds,
  type TeacherView,
} from '../../data/tpr';
import { setTeacherMode } from '../../lib/useTeacherMode';
import { byTest } from './groupStats';
import { estimateLevel, levelRows } from './level';
import { errKey } from './SharePanel';

const germanTitles = new Map<string, string>([
  ...questionSets.map((s) => [s.id, s.title] as const),
  ...lessons.map((l) => [l.id, `${l.level.toUpperCase().replace('-', '.')} · ${l.title}`] as const),
]);
const lesenNo = new Map(lesenSets.map((s) => [s.id, s.number]));
const hoerenNo = new Map(hoerenSets.map((s) => [s.id, s.number]));
const tone = (pct: number) =>
  pct >= 80
    ? 'border-good bg-good-bg text-good'
    : pct >= 50
      ? 'border-field-border bg-surface'
      : 'border-again text-again';

/** TPR-03.3: the teacher's view of a group: nicks and aggregates, nothing else. */
export function TeacherPage() {
  const { t, i18n } = useTranslation();
  const [creds, setCreds] = useState<TeacherCreds | null>(() => loadTeacher());
  const [form, setForm] = useState({ groupCode: '', teacherCode: '', remember: false });
  const [view, setView] = useState<TeacherView | null>(null);
  const [msg, setMsg] = useState('');
  const [note, setNote] = useState('');
  const [rm, setRm] = useState<string | null>(null);
  const [delGroup, setDelGroup] = useState(false);
  const [creator, setCreator] = useState('');
  const [tab, setTab] = useState<'students' | 'tests'>('students');

  /** A topic id as a readable name: German set/lesson title, or "Lesen · Satz 1" (never a raw id). */
  const topicName = (id: string): string => {
    const g = germanTitles.get(id);
    if (g) return g;
    const l = lesenNo.get(id);
    if (l !== undefined) return t('lesen.set', { n: l });
    const h = hoerenNo.get(id);
    if (h !== undefined) return t('hoeren.set', { n: h });
    return id;
  };

  const run = useCallback(
    async <T,>(fn: () => Promise<T>): Promise<T | null> => {
      setMsg('');
      try {
        return await fn();
      } catch (e) {
        setMsg(t(errKey(e) as 'tpr.err.server'));
        return null;
      }
    },
    [t],
  );

  const load = useCallback(
    async (c: TeacherCreds) => {
      const v = await run(() => call<TeacherView>('/teacher/view', c));
      if (v) {
        setView(v);
        setTeacherMode(true); // valid teacher code: group and projector mode appear on this device
      } else setView(null);
    },
    [run],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: load once for the remembered codes
  useEffect(() => {
    if (creds) void load(creds);
  }, [creds]);

  const open = () => {
    const c = {
      groupCode: form.groupCode.trim().toUpperCase(),
      teacherCode: form.teacherCode.trim().toUpperCase(),
    };
    if (form.remember) saveTeacher(c);
    setCreds(c);
  };
  const forget = () => {
    saveTeacher(null);
    setTeacherMode(false);
    setCreds(null);
    setView(null);
    setNote('');
  };
  const field = 'mt-1 w-full rounded-2xl border-2 border-field-border bg-surface p-3 font-bold';
  const btn = 'rounded-button border border-field-border bg-surface px-4 py-2 font-bold';
  const day = (d: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
      new Date(`${d}T12:00:00`),
    );

  const tests = view ? byTest(view.members) : [];
  const members = view
    ? [...view.members].sort(
        (a, b) => a.active.localeCompare(b.active) || a.nick.localeCompare(b.nick),
      )
    : [];

  return (
    <main className="mx-auto max-w-3xl p-6" data-testid="teacher-page">
      <h1 className="mb-1 text-3xl font-extrabold">{t('tpr.t.title')}</h1>
      <p className="mb-4 text-muted">{t('tpr.t.hint')}</p>

      {!creds && (
        <form
          className="mb-6 rounded-card bg-surface p-4 shadow-card"
          onSubmit={(e) => {
            e.preventDefault();
            open();
          }}
        >
          <label className="block font-bold" htmlFor="t-group">
            {t('tpr.codeLabel')}
          </label>
          <input
            id="t-group"
            className={field}
            autoComplete="off"
            maxLength={6}
            value={form.groupCode}
            onChange={(e) => setForm({ ...form, groupCode: e.target.value })}
          />
          <label className="mt-3 block font-bold" htmlFor="t-code">
            {t('tpr.t.teacherCode')}
          </label>
          <input
            id="t-code"
            type="password"
            className={field}
            autoComplete="off"
            maxLength={20}
            value={form.teacherCode}
            onChange={(e) => setForm({ ...form, teacherCode: e.target.value })}
          />
          <label className="mt-3 flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.remember}
              onChange={(e) => setForm({ ...form, remember: e.target.checked })}
            />
            {t('tpr.t.remember')}
          </label>
          <button type="submit" className={`${btn} mt-3`}>
            {t('tpr.t.open')}
          </button>
        </form>
      )}

      {msg && (
        <p role="alert" className="mb-3 font-bold text-again">
          {msg}
        </p>
      )}
      {note && (
        <p
          role="status"
          className="mb-3 rounded-card bg-accent-soft p-3 font-bold"
          data-testid="tpr-note"
        >
          {note}
        </p>
      )}

      {creds && (
        <div className="mb-4 flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={() => void load(creds)}>
            {t('tpr.t.reload')}
          </button>
          <button
            type="button"
            className={btn}
            onClick={async () => {
              const r = await run(() => call<{ teacherCode: string }>('/teacher/rotate', creds));
              if (!r) return;
              const next = { ...creds, teacherCode: r.teacherCode };
              if (loadTeacher()) saveTeacher(next);
              setCreds(next);
              setNote(t('tpr.t.rotated', { code: r.teacherCode }));
            }}
          >
            {t('tpr.t.rotate')}
          </button>
          <button
            type="button"
            className={btn}
            onClick={async () => {
              const r = await run(() =>
                call<{ groupCode: string }>('/teacher/rotate-group', creds),
              );
              if (!r) return;
              const next = { ...creds, groupCode: r.groupCode };
              if (loadTeacher()) saveTeacher(next);
              setCreds(next);
              setNote(t('tpr.t.rotatedGroup', { code: r.groupCode }));
            }}
          >
            {t('tpr.t.rotateGroup')}
          </button>
          <button type="button" className={`${btn} text-again`} onClick={() => setDelGroup(true)}>
            {t('tpr.t.deleteGroup')}
          </button>
          <button type="button" className={btn} onClick={forget}>
            {t('tpr.t.forget')}
          </button>
        </div>
      )}

      {view && (
        <section aria-label={t('tpr.t.title')}>
          <p className="mb-2 text-sm text-muted">
            {t('tpr.t.group', { code: view.group.code })} · {t('tpr.t.caption')}
          </p>
          {members.length === 0 && <p>{t('tpr.t.empty')}</p>}
          <div className="mb-3 flex overflow-hidden rounded-button border border-field-border">
            {(['students', 'tests'] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={tab === k}
                data-testid={`tpr-tab-${k}`}
                onClick={() => setTab(k)}
                className="flex-1 px-3 py-2 font-bold aria-pressed:bg-accent aria-pressed:text-white"
              >
                {t(k === 'students' ? 'tpr.t.tabStudents' : 'tpr.t.tabTests')}
              </button>
            ))}
          </div>
          {tab === 'tests' && (
            <div data-testid="tpr-tests">
              {tests.length === 0 && <p>{t('tpr.t.noTests')}</p>}
              <ul className="grid gap-2">
                {tests.map((r) => (
                  <li key={r.topicId} className="rounded-card bg-surface p-3 shadow-card">
                    <details data-testid="tpr-test">
                      <summary className="cursor-pointer font-extrabold">
                        {topicName(r.topicId)}
                        <span className="ms-2 font-bold text-muted">
                          {t('tpr.t.testSummary', {
                            done: r.done.length,
                            all: members.length,
                            pct: r.avgBest,
                          })}
                        </span>
                      </summary>
                      <ul className="mt-2 text-sm">
                        {r.done.map((d) => (
                          <li key={d.nick}>
                            <b>{d.nick}</b>:{' '}
                            {t('tpr.t.testRow', { best: d.best, last: d.last, n: d.attempts })}
                          </li>
                        ))}
                      </ul>
                      {r.missing.length > 0 && (
                        <p className="mt-2 text-sm text-muted">
                          {t('tpr.t.notYet', { names: r.missing.join(', ') })}
                        </p>
                      )}
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ul className={`grid gap-3 ${tab === 'tests' ? 'hidden' : ''}`}>
            {members.map((m) => (
              <li
                key={m.nick}
                className="rounded-card bg-surface p-4 shadow-card"
                data-testid="tpr-member"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-lg font-extrabold">{m.nick}</h2>
                  <span className="text-sm text-muted">
                    {t('tpr.t.active', { day: day(m.active) })}
                  </span>
                </div>
                <p className="mt-1 font-bold" data-testid="tpr-level">
                  {t('tpr.t.level')}:{' '}
                  {estimateLevel(m.topics) ?? (
                    <span className="text-muted">{t('tpr.t.levelNone')}</span>
                  )}
                </p>
                <ul className="mt-1 text-sm text-muted">
                  {levelRows(m.topics).map((r) => (
                    <li key={r.level}>
                      {t('tpr.t.byLevel', { level: r.level, n: r.answers, pct: r.avg })}
                    </li>
                  ))}
                </ul>
                {m.topics.length === 0 ? (
                  <p className="text-sm text-muted">{t('tpr.t.noTopics')}</p>
                ) : (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {m.topics.map((x) => (
                      <li
                        key={x.topicId}
                        className={`rounded-full border-2 px-3 py-1 text-sm font-bold ${tone(x.best)}`}
                        title={t('tpr.t.topicTip', {
                          n: x.attempts,
                          last: x.last,
                          day: day(x.lastAt),
                        })}
                      >
                        {topicName(x.topicId)} · {x.best}%
                      </li>
                    ))}
                  </ul>
                )}
                <button
                  type="button"
                  className="mt-2 text-sm font-bold text-again"
                  onClick={() => setRm(m.nick)}
                >
                  {t('tpr.t.remove')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8 rounded-card bg-surface p-4 shadow-card">
        <h2 className="text-lg font-extrabold">{t('tpr.t.createTitle')}</h2>
        <p className="text-sm text-muted">{t('tpr.t.createHint')}</p>
        <input
          type="password"
          className={field}
          autoComplete="off"
          aria-label={t('tpr.t.creatorCode')}
          placeholder={t('tpr.t.creatorCode')}
          value={creator}
          onChange={(e) => setCreator(e.target.value)}
        />
        <button
          type="button"
          className={`${btn} mt-2`}
          onClick={async () => {
            const r = await run(() =>
              call<{ groupCode: string; teacherCode: string }>('/group/create', {
                creatorCode: creator,
              }),
            );
            if (r) {
              setNote(t('tpr.t.created', { group: r.groupCode, code: r.teacherCode }));
              setCreator('');
            }
          }}
        >
          {t('tpr.t.create')}
        </button>
      </section>

      <p className="mt-6">
        <Link to="/profile" className="font-bold text-accent">
          {t('tpr.t.back')}
        </Link>
      </p>

      <Dialog
        open={rm !== null}
        danger
        title={t('tpr.t.removeTitle')}
        hint={t('tpr.t.removeHint', { nick: rm ?? '' })}
        okLabel={t('tpr.t.remove')}
        onClose={() => setRm(null)}
        onSubmit={async () => {
          const nick = rm;
          setRm(null);
          if (creds && nick && (await run(() => call('/teacher/remove', { ...creds, nick }))))
            void load(creds);
        }}
      />
      <Dialog
        open={delGroup}
        danger
        title={t('tpr.t.deleteTitle')}
        hint={t('tpr.t.deleteHint')}
        okLabel={t('tpr.t.deleteGroup')}
        onClose={() => setDelGroup(false)}
        onSubmit={async () => {
          setDelGroup(false);
          if (creds && (await run(() => call('/teacher/delete-group', creds)))) forget();
        }}
      />
    </main>
  );
}
