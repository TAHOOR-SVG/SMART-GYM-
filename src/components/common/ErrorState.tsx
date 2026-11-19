import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from './Button';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Unable to load view',
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center text-center py-10 px-6 rounded-xl border border-red-500/30 bg-red-950/20"
    >
      <div className="h-12 w-12 rounded-xl bg-red-950/60 border border-red-500/30 flex items-center justify-center mb-4">
        <AlertCircle className="h-5 w-5 text-red-400" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-[var(--sg-text-primary)]">{title}</h3>
      <p className="mt-1.5 text-sm text-[var(--sg-text-secondary)] max-w-md">{message}</p>
      {onRetry && (
        <div className="mt-5">
          <Button variant="secondary" size="sm" onClick={onRetry}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}
    </div>
  );
}
