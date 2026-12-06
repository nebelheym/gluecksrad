import { type FormEvent, type ReactNode, useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

interface Props {
  open: boolean;
  title: string;
  hint?: string;
  /** when set, shows a text field with this initial value and returns its content */
  field?: {
    value: string;
    label: string;
    multiline?: boolean;
    password?: boolean;
    optional?: boolean;
  };
  okLabel: string;
  danger?: boolean;
  onClose: () => void;
  onSubmit: (value: string) => void;
  children?: ReactNode;
}

/** Modal dialog on the native <dialog>: focus trap and Esc come for free. */
export function Dialog({ open, title, hint, field, okLabel, danger, onClose, onSubmit }: Props) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const fieldId = useId();
  const input = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      input.current?.select();
    }
    if (!open && d.open) d.close();
  }, [open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(input.current?.value ?? '');
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="m-auto w-[min(92vw,26rem)] rounded-card bg-surface p-5 text-ink shadow-card backdrop:bg-ink/50"
    >
      <form onSubmit={submit} className="flex flex-col gap-3">
        <h2 className="text-xl font-extrabold">{title}</h2>
        {hint && <p className="text-muted">{hint}</p>}
        {field && (
          <div className="flex flex-col gap-1">
            <label htmlFor={fieldId} className="text-sm font-bold">
              {field.label}
            </label>
            {field.multiline ? (
              <textarea
                ref={input}
                id={fieldId}
                defaultValue={field.value}
                rows={8}
                maxLength={20000}
                className="rounded-button border border-field-border bg-bg px-3 py-2"
              />
            ) : (
              <input
                ref={input}
                id={fieldId}
                type={field.password ? 'password' : 'text'}
                autoComplete="off"
                defaultValue={field.value}
                maxLength={40}
                className="rounded-button border border-field-border bg-bg px-3 py-2"
              />
            )}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-button border border-field-border px-4 py-2 font-bold"
          >
            {t('dlg.cancel')}
          </button>
          <button
            type="submit"
            className={`rounded-button px-4 py-2 font-bold text-white ${danger ? 'bg-again' : 'bg-accent'}`}
          >
            {okLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
