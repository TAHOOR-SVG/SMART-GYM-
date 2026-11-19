import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useAppState } from '../../hooks/useAppState';

export function ToastContainer() {
  const { toasts, dismissToast } = useAppState();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.variant === 'error'
            ? AlertCircle
            : toast.variant === 'success'
              ? CheckCircle2
              : Info;
        const iconColor =
          toast.variant === 'error'
            ? 'text-red-400'
            : toast.variant === 'success'
              ? 'text-emerald-400'
              : toast.variant === 'warning'
                ? 'text-amber-400'
                : 'text-[var(--sg-text-secondary)]';

        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto rounded-xl bg-[var(--sg-bg-card)] border border-[var(--sg-border)] shadow-xl p-3.5 flex items-start gap-3"
          >
            <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${iconColor}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[var(--sg-text-primary)]">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-[var(--sg-text-secondary)]">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label={`Dismiss ${toast.title}`}
              className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-md text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
