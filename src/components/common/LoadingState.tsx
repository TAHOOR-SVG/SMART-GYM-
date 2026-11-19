import React from 'react';

export interface LoadingStateProps {
  rows?: number;
  label?: string;
}

export function LoadingState({ rows = 3, label = 'Loading SmartGym data' }: LoadingStateProps) {
  return (
    <div className="space-y-3" role="status" aria-label={label}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="h-16 rounded-xl bg-[var(--sg-bg-card)] border border-[var(--sg-border)] animate-pulse px-5 flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[var(--sg-bg-elevated)]" />
            <div className="space-y-2">
              <div className="h-3.5 w-36 rounded bg-[var(--sg-bg-elevated)]" />
              <div className="h-3 w-24 rounded bg-[var(--sg-bg-elevated)]" />
            </div>
          </div>
          <div className="h-3.5 w-16 rounded bg-[var(--sg-bg-elevated)]" />
        </div>
      ))}
    </div>
  );
}
