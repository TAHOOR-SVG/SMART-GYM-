import React, { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  helperText?: string;
  showPasswordToggle?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    error,
    helperText,
    showPasswordToggle = false,
    type = 'text',
    id,
    className = '',
    ...rest
  },
  ref
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [visible, setVisible] = useState(false);

  const resolvedType = showPasswordToggle ? (visible ? 'text' : 'password') : type;

  return (
    <div className="space-y-1.5 w-full">
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-[var(--sg-text-primary)]"
      >
        {label}
      </label>
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          type={resolvedType}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? `${inputId}-error` : helperText ? `${inputId}-help` : undefined}
          className={`w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border px-3.5 py-2.5 text-sm text-[var(--sg-text-primary)] placeholder:text-[var(--sg-text-secondary)]/60 transition-colors focus:outline-none focus:ring-2 focus:ring-[#E63946]/60 ${
            error
              ? 'border-red-500/80 focus:border-red-500'
              : 'border-[var(--sg-border)] focus:border-[#E63946]'
          } ${showPasswordToggle ? 'pr-11' : ''} ${className}`}
          {...rest}
        />
        {showPasswordToggle && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? `Hide ${label}` : `Show ${label}`}
            className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] focus-visible:outline-2 focus-visible:outline-[#E63946] cursor-pointer"
          >
            {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          </button>
        )}
      </div>
      {error && (
        <p id={`${inputId}-error`} role="alert" className="text-xs text-red-400">
          {error}
        </p>
      )}
      {!error && helperText && (
        <p id={`${inputId}-help`} className="text-xs text-[var(--sg-text-secondary)]">
          {helperText}
        </p>
      )}
    </div>
  );
});
