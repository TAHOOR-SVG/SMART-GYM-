import React from 'react';
import { AlertTriangle, CheckCircle2, Info, WifiOff } from 'lucide-react';

export interface StatusIndicatorProps {
  variant: 'neutral' | 'success' | 'warning' | 'danger';
  label: string;
  icon?: 'offline' | 'warning' | 'success' | 'info';
}

const VARIANT_STYLES: Record<StatusIndicatorProps['variant'], string> = {
  neutral: 'text-[var(--sg-text-secondary)]',
  success: 'text-emerald-400',
  warning: 'text-amber-400',
  danger: 'text-red-400',
};

export function StatusIndicator({ variant, label, icon = 'info' }: StatusIndicatorProps) {
  const IconComp =
    icon === 'offline'
      ? WifiOff
      : icon === 'warning'
        ? AlertTriangle
        : icon === 'success'
          ? CheckCircle2
          : Info;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${VARIANT_STYLES[variant]}`}>
      <IconComp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
