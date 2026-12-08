import { type ReactNode, useEffect, useRef } from 'react';

interface Props {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  testId?: string;
}

/** Modal sheet on the native <dialog> (focus trap and Esc for free); content is free-form. */
export function Sheet({ open, title, onClose, children, testId }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={title}
      data-testid={testId}
      className="m-auto max-h-[92vh] w-[min(94vw,32rem)] overflow-y-auto rounded-card bg-surface p-5 text-ink shadow-card backdrop:bg-ink/50"
    >
      {open && children}
    </dialog>
  );
}
