import React from 'react';

export interface CardProps {
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  elevated?: boolean;
}

const PADDING_MAP = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export function Card({ children, className = '', padding = 'md', elevated = false }: CardProps) {
  return (
    <div
      className={`rounded-xl border border-[var(--sg-border)] ${
        elevated ? 'bg-[var(--sg-bg-elevated)]' : 'bg-[var(--sg-bg-card)]'
      } ${PADDING_MAP[padding]} ${className}`}
    >
      {children}
    </div>
  );
}
