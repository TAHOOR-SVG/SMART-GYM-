import React from 'react';

export interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export function BrandLogo({ compact = false, className = '' }: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect x="2" y="2" width="28" height="28" rx="7" fill="#181818" stroke="#292929" strokeWidth="1.5" />
        <rect x="7" y="10" width="4" height="12" rx="1.5" fill="#E63946" />
        <rect x="21" y="10" width="4" height="12" rx="1.5" fill="#E63946" />
        <rect x="12" y="14" width="8" height="4" rx="1" fill="#FFFFFF" />
        <circle cx="16" cy="8.5" r="1.5" fill="#A1A1AA" />
        <circle cx="16" cy="23.5" r="1.5" fill="#A1A1AA" />
      </svg>
      {!compact && (
        <span className="font-display text-lg font-bold tracking-tight text-[var(--sg-text-primary)]">
          SMART<span className="text-[#E63946]">GYM</span>
        </span>
      )}
    </span>
  );
}
