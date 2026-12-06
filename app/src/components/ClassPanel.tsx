import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { exportClasses, parseBackup } from '../data/backup';
import { buildShareLink, shareSupported } from '../data/share';
import { MAX_CLASSES, MAX_STUDENTS, useStore } from '../data/store';
import { Dialog } from './Dialog';

type Dlg =
  | 'new'
  | 'rename'
  | 'delete'
  | 'reimport'
  | 'paste'
  | 'share'
  | { link: string }
  | { rename: string }
  | null;

interface Props {
  /** called after the active class was switched or replaced by a re-import */
  onChange?: () => void;
}

/** Class picker, attendance list and class dialogs (shared by the wheel and Sprechen). */
export function ClassPanel({ onChange }: Props) {
  const { t } = useTranslation();
  const s = useStore();
  const cls = s.activeClass();
  const [dlg, setDlg] = useState<Dlg>(null);
  const [newName, setNewName] = useState('');
  const [message, setMessage] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const saveBackup = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([exportClasses(s.classes)], { type: 'application/json' }),
    );
    a.download = `startklar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const loadBackup = async (f: File | undefined) => {
    if (!f) return;
    try {
      const room = MAX_CLASSES - s.classes.length;
      const n = s.addClasses(parseBackup(await f.text(), s.deviceId, room));
      setMessage(n ? t('toast.backupLoaded', { n }) : t('toast.classLimit', { n: MAX_CLASSES }));
      onChange?.();
    } catch {
      setMessage(t('toast.backupBad'));
    }
    if (file.current) file.current.value = '';
  };

  const addName = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = e.currentTarget.elements.namedItem('name') as HTMLInputElement;
    if (s.addStudent(input.value)) input.value = '';
  };

  return (
    <>
      <div className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold">{t('class.label')}</span>
          <select
            value={s.activeClassId}
            onChange={(e) => {
              s.setActiveClass(e.target.value);
              onChange?.();
            }}
            className="rounded-button border border-field-border bg-bg px-2 py-1.5"
          >
            {s.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2 text-sm font-bold">
          <button
            type="button"
            onClick={() => setDlg('new')}
            className="rounded-button border border-field-border px-2.5 py-1"
          >
            {t('class.new')}
          </button>
          <button
            type="button"
            onClick={() => setDlg('rename')}
            className="rounded-button border border-field-border px-2.5 py-1"
          >
            {t('class.rename')}
          </button>
          <button
            type="button"
            disabled={s.classes.length <= 1}
            onClick={() => setDlg('delete')}
            className="rounded-button border border-field-border px-2.5 py-1 disabled:opacity-40"
          >
            {t('class.delete')}
          </button>
        </div>

        <h2 className="mt-2 text-lg font-extrabold">{t('side.title')}</h2>
        <div className="flex gap-2 text-sm font-bold">
          <button
            type="button"
            onClick={() => s.setAllPresent(true)}
            title={t('side.allPresentTitle')}
            className="rounded-button border border-field-border px-2.5 py-1"
          >
            {t('side.allPresent')}
          </button>
          <button
            type="button"
            onClick={() => s.setAllPresent(false)}
            title={t('side.allAbsentTitle')}
            className="rounded-button border border-field-border px-2.5 py-1"
          >
            {t('side.allAbsent')}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setDlg('paste')}
          className="self-start rounded-button border border-field-border px-2.5 py-1 text-sm font-bold"
        >
          {t('side.paste')}
        </button>
        <form onSubmit={addName}>
          <input
            name="name"
            maxLength={40}
            autoComplete="off"
            placeholder={t('side.addPlaceholder')}
            aria-label={t('side.addPlaceholder')}
            className="w-full rounded-button border border-field-border bg-bg px-3 py-2"
          />
        </form>

        {cls.students.length === 0 ? (
          <p className="text-muted">{t('side.empty')}</p>
        ) : (
          <ul className="flex max-h-[50vh] flex-col gap-1 overflow-y-auto">
            {cls.students.map((st) => (
              <li
                key={st.id}
                className="flex items-center gap-2 rounded-button px-1 py-1 hover:bg-bg"
              >
                <label className="flex flex-1 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={st.present}
                    onChange={(e) => s.setPresent(st.id, e.target.checked)}
                    className="size-5"
                  />
                  <span className={st.present ? '' : 'text-muted line-through'}>{st.name}</span>
                  {cls.wheelExcl.includes(st.id) && (
                    <span className="rounded-full bg-good px-2 text-xs font-bold text-white">
                      {t('badge.wheel')}
                    </span>
                  )}
                </label>
                <button
                  type="button"
                  onClick={() => setDlg({ rename: st.id })}
                  title={t('side.rename')}
                  aria-label={`${t('side.rename')}: ${st.name}`}
                  className="px-2 text-muted hover:text-ink"
                >
                  ✏️
                </button>
                <button
                  type="button"
                  onClick={() => s.removeStudent(st.id)}
                  title={t('side.remove')}
                  aria-label={`${t('side.remove')}: ${st.name}`}
                  className="px-2 text-muted hover:text-ink"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-2 text-sm font-bold">
          <button
            type="button"
            onClick={saveBackup}
            className="rounded-button border border-field-border px-2.5 py-1"
          >
            {t('data.export')}
          </button>
          <button
            type="button"
            onClick={() => file.current?.click()}
            className="rounded-button border border-field-border px-2.5 py-1"
          >
            {t('data.import')}
          </button>
          <button
            type="button"
            onClick={() => setDlg('share')}
            title={t('class.share')}
            className="rounded-button border border-field-border px-2.5 py-1"
          >
            🔗 {t('class.share')}
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            data-testid="backup-file"
            onChange={(e) => void loadBackup(e.target.files?.[0])}
          />
        </div>
        <button
          type="button"
          onClick={() => setDlg('reimport')}
          className="rounded-button border border-field-border px-2.5 py-1 text-sm font-bold"
        >
          {t('data.reimport')}
        </button>
        <p className="text-sm text-muted">{t('data.privacy')}</p>
        <p className="text-sm font-bold text-good" aria-live="polite">
          {message}
        </p>
      </div>

      {dlg === 'new' && (
        <Dialog
          open
          title={t('dlg.newClass')}
          field={{ value: newName, label: t('dlg.className') }}
          okLabel={t('dlg.add')}
          onClose={() => setDlg(null)}
          onSubmit={(v) => {
            s.addClass(v);
            setNewName('');
            setDlg(null);
          }}
        />
      )}
      {dlg === 'rename' && (
        <Dialog
          open
          title={t('dlg.renameClass')}
          field={{ value: cls.name, label: t('dlg.className') }}
          okLabel={t('dlg.save')}
          onClose={() => setDlg(null)}
          onSubmit={(v) => {
            s.renameClass(v);
            setDlg(null);
          }}
        />
      )}
      {dlg === 'paste' && (
        <Dialog
          open
          title={t('dlg.pasteTitle')}
          hint={t('dlg.pasteHint')}
          field={{ value: '', label: t('dlg.pasteTitle'), multiline: true }}
          okLabel={t('dlg.add')}
          onClose={() => setDlg(null)}
          onSubmit={(v) => {
            const r = s.addNames(v.split(/[\n\r,;]+/));
            setMessage(
              r.hitLimit
                ? t('toast.limit', { n: MAX_STUDENTS })
                : r.added
                  ? t('toast.imported', { n: r.added })
                  : t('toast.importNone'),
            );
            setDlg(null);
          }}
        />
      )}
      {typeof dlg === 'object' && dlg !== null && 'rename' in dlg && (
        <Dialog
          open
          title={t('dlg.renameStudent')}
          hint={t('dlg.renameStudentHint')}
          field={{
            value: cls.students.find((x) => x.id === dlg.rename)?.name ?? '',
            label: t('dlg.renameStudentHint'),
          }}
          okLabel={t('dlg.save')}
          onClose={() => setDlg(null)}
          onSubmit={(v) => {
            if (s.renameStudent(dlg.rename, v)) setMessage(t('toast.renamed'));
            setDlg(null);
          }}
        />
      )}
      {dlg === 'share' && (
        <Dialog
          open
          title={t('dlg.shareTitle')}
          hint={t('dlg.shareHint')}
          field={{ value: '', label: t('dlg.pwTitle'), password: true }}
          okLabel={t('dlg.shareCreate')}
          onClose={() => setDlg(null)}
          onSubmit={(pw) => {
            if (!shareSupported()) {
              setMessage(t('toast.shareBad'));
              setDlg(null);
              return;
            }
            const base = `${location.origin}${location.pathname}`;
            void buildShareLink(cls, base, pw).then(async (link) => {
              try {
                await navigator.clipboard.writeText(link);
                setMessage(t('toast.shareCopied'));
              } catch {
                /* the person copies it from the next dialog */
              }
              setDlg({ link });
            });
          }}
        />
      )}
      {typeof dlg === 'object' && dlg !== null && 'link' in dlg && (
        <Dialog
          open
          title={t('dlg.shareLinkTitle')}
          hint={t('dlg.shareLinkHint')}
          field={{ value: dlg.link, label: t('dlg.shareLinkTitle'), multiline: true }}
          okLabel={t('dlg.ok')}
          onClose={() => setDlg(null)}
          onSubmit={() => setDlg(null)}
        />
      )}
      {dlg === 'delete' && (
        <Dialog
          open
          danger
          title={t('dlg.deleteClassTitle')}
          hint={t('dlg.deleteClass', { name: cls.name })}
          okLabel={t('dlg.delete')}
          onClose={() => setDlg(null)}
          onSubmit={() => {
            s.deleteActiveClass();
            setDlg(null);
          }}
        />
      )}
      {dlg === 'reimport' && (
        <Dialog
          open
          danger
          title={t('data.reimport')}
          hint={t('dlg.reimportHint')}
          okLabel={t('dlg.importBtn')}
          onClose={() => setDlg(null)}
          onSubmit={() => {
            setMessage(s.reimport() ? t('toast.reimported') : t('toast.reimportNone'));
            onChange?.();
            setDlg(null);
          }}
        />
      )}
    </>
  );
}
