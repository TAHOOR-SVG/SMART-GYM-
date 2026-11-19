import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'bg-[#E63946] text-white hover:bg-[#FF4655] active:bg-[#D62839] border border-transparent shadow-sm',
  secondary:
    'bg-[var(--sg-bg-elevated)] text-[var(--sg-text-primary)] hover:bg-[#2a2a2a] border border-[var(--sg-border)]',
  outline:
    'bg-transparent text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)] border border-[var(--sg-border)]',
  ghost:
    'bg-transparent text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)] border border-transparent',
  danger:
    'bg-red-950/60 text-red-200 hover:bg-red-900/80 border border-red-500/40',
};

const SIZE_CLASSES: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'min-h-[40px] px-3.5 py-2 text-xs',
  md: 'min-h-[44px] px-5 py-2.5 text-sm',
  lg: 'min-h-[48px] px-6 py-3 text-sm',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E63946] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
