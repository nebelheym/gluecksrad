import { type FormEvent, type ReactNode, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

interface Props {
  open: boolean;
  title: string;
  hint?: string;
  /** when set, shows a text field with this initial value and returns its content */
  field?: { value: string; label: string };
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
  const input = useRef<HTMLInputElement>(null);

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
      className="m-auto w-[min(92vw,26rem)] rounded-lg bg-surface p-5 text-text shadow-card backdrop:bg-black/50"
    >
      <form onSubmit={submit} className="flex flex-col gap-3">
        <h2 className="text-xl font-extrabold">{title}</h2>
        {hint && <p className="text-text-muted">{hint}</p>}
        {field && (
          <label className="flex flex-col gap-1">
            <span className="text-sm font-bold">{field.label}</span>
            <input
              ref={input}
              defaultValue={field.value}
              maxLength={40}
              className="rounded-md border border-border bg-bg px-3 py-2"
            />
          </label>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-border px-4 py-2 font-bold"
          >
            {t('dlg.cancel')}
          </button>
          <button
            type="submit"
            className={`rounded-md px-4 py-2 font-bold text-primary-contrast ${danger ? 'bg-red-700' : 'bg-primary'}`}
          >
            {okLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
