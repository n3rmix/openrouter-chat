import { useToastStore } from '../store/toastStore';
import { AlertIcon, CheckIcon, InfoIcon, XIcon } from './Icons';

const styles: Record<string, string> = {
  info: 'border-line',
  success: 'border-ok/40',
  error: 'border-danger/50',
};

export function Toasts() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-3 sm:items-end sm:p-4"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-lg border bg-surface p-3 shadow-lg ${styles[toast.kind]}`}
        >
          <span
            className={
              toast.kind === 'error'
                ? 'mt-0.5 text-danger'
                : toast.kind === 'success'
                  ? 'mt-0.5 text-ok'
                  : 'mt-0.5 text-muted'
            }
          >
            {toast.kind === 'error' ? (
              <AlertIcon />
            ) : toast.kind === 'success' ? (
              <CheckIcon />
            ) : (
              <InfoIcon />
            )}
          </span>
          <div className="min-w-0 flex-1 text-sm">
            {toast.title ? <p className="font-semibold">{toast.title}</p> : null}
            <p className="text-muted">{toast.message}</p>
          </div>
          <button
            type="button"
            className="btn btn-ghost p-1"
            onClick={() => dismiss(toast.id)}
            aria-label="Dismiss message"
          >
            <XIcon width={14} height={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
