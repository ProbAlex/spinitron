import { AlertTriangle, CheckCircle2, Info, RotateCcw, X, XCircle } from 'lucide-react';
import { useSpinitronStore, type ToastItem } from '../../store/useSpinitronStore';

function ToastIcon({ variant }: { variant: ToastItem['variant'] }) {
  switch (variant) {
    case 'success':
      return <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--status-success)' }} />;
    case 'warning':
      return <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: 'var(--status-warning)' }} />;
    case 'danger':
      return <XCircle className="h-4 w-4 shrink-0" style={{ color: 'var(--status-danger)' }} />;
    default:
      return <Info className="h-4 w-4 shrink-0" style={{ color: 'var(--metal-mid)' }} />;
  }
}

export function ToastContainer() {
  const toasts = useSpinitronStore((s) => s.toasts);
  const dismissToast = useSpinitronStore((s) => s.dismissToast);
  const undo = useSpinitronStore((s) => s.undo);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5.2rem+var(--safe-bottom))] lg:bottom-6 z-[60] flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className="toast-item pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl px-4 py-3 text-sm"
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            border: '1px solid var(--border-strong)',
            boxShadow: '0 10px 28px rgba(0, 0, 0, 0.42)',
            color: 'var(--text-primary)',
          }}
        >
          <ToastIcon variant={toast.variant} />
          <span className="flex-1 min-w-0 leading-snug">{toast.message}</span>

          {toast.canUndo && (
            <button
              type="button"
              onClick={() => {
                undo();
                dismissToast(toast.id);
              }}
              className="pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold cursor-pointer shrink-0"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--text-on-accent)',
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Undo
            </button>
          )}

          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="pressable inline-flex h-7 w-7 items-center justify-center rounded-full cursor-pointer shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
