/**
 * Toasts — status and error messages, stacked in the corner of the canvas.
 *
 * These replace the single truncated line that used to sit in the
 * toolbar: backend errors carry the whole API message ("Allocation
 * failed: API error 400: No address pools defined — add a pool first"),
 * which has to be readable in full, so a toast wraps instead of clipping.
 *
 * Confirmations fade out on their own; errors stay until dismissed,
 * because an error the user never managed to read is the bug this
 * component exists to fix.
 */

import { useEffect } from "react";

export type ToastKind = "info" | "error";

export interface ToastMessage {
  id: number;
  kind: ToastKind;
  message: string;
}

/** How long a confirmation stays on screen. */
const INFO_TIMEOUT_MS = 5000;

interface ItemProps {
  toast: ToastMessage;
  onDismiss: (id: number) => void;
}

function ToastItem({ toast, onDismiss }: ItemProps) {
  useEffect(() => {
    if (toast.kind === "error") return; // errors wait for the user
    const timer = setTimeout(() => onDismiss(toast.id), INFO_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <div className={`toast ${toast.kind}`} role={toast.kind === "error" ? "alert" : "status"}>
      <span className="toast-message">{toast.message}</span>
      <button
        className="toast-close"
        title="Dismiss"
        aria-label="Dismiss"
        onClick={() => onDismiss(toast.id)}
      >
        ✕
      </button>
    </div>
  );
}

interface Props {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

export default function Toasts({ toasts, onDismiss }: Props) {
  if (toasts.length === 0) return null;
  return (
    <div className="toast-stack">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
