import React from 'react';
import { LucideIcon } from 'lucide-react';

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ icon: Icon, title, description, action, className = '' }: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center py-10 px-6 rounded-xl border border-dashed border-[var(--sg-border)] bg-[var(--sg-bg-secondary)]/60 ${className}`}
    >
      <div className="h-12 w-12 rounded-xl bg-[var(--sg-bg-elevated)] border border-[var(--sg-border)] flex items-center justify-center mb-4">
        <Icon className="h-5 w-5 text-[var(--sg-text-secondary)]" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-[var(--sg-text-primary)]">{title}</h3>
      <p className="mt-1.5 text-sm text-[var(--sg-text-secondary)] max-w-md">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
