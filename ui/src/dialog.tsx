"use client";
// A modal dialog on the browser's own <dialog>: focus moves into it and stays there, Escape closes it, and focus returns to what opened it.
// Named by its heading. It needs nothing around it; every class name is the app's.
import { useEffect, useId, useRef, type ReactNode } from "react";

/** Class names by what they are for. `body`, `actions`, `cancel` and `confirm` are ConfirmDialog's. */
export type DialogLook = Partial<Record<"dialog" | "title" | "body" | "actions" | "cancel" | "confirm", string>>;

export type DialogProps = { open: boolean; title: string; onClose: () => void; look?: DialogLook; children: ReactNode };

export function Dialog({ open, title, onClose, look = {}, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={titleId} onClose={onClose} className={look.dialog}>
      {open ? (
        <>
          <h2 id={titleId} className={look.title}>
            {title}
          </h2>
          {children}
        </>
      ) : null}
    </dialog>
  );
}

export type ConfirmDialogProps = Omit<DialogProps, "children"> & {
  text: ReactNode;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
  busy?: boolean;
};

/** A question with Cancel, where the focus starts, and a destructive confirm. */
export function ConfirmDialog({ text, confirm, cancel, onConfirm, busy = false, look = {}, ...dialog }: ConfirmDialogProps) {
  return (
    <Dialog {...dialog} look={look}>
      <div className={look.body}>{text}</div>
      <div className={look.actions}>
        <button type="button" autoFocus onClick={dialog.onClose} className={look.cancel}>
          {cancel}
        </button>
        <button type="button" disabled={busy} onClick={onConfirm} className={look.confirm}>
          {confirm}
        </button>
      </div>
    </Dialog>
  );
}
