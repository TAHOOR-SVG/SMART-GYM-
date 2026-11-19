import React, { useState } from 'react';
import { Dumbbell } from 'lucide-react';

export interface SmartImageProps {
  src: string;
  alt: string;
  title?: string;
  className?: string;
  aspectClass?: string;
}

export function SmartImage({
  src,
  alt,
  title,
  className = '',
  aspectClass = 'aspect-[4/3]',
}: SmartImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`relative overflow-hidden bg-gradient-to-br from-[#181818] via-[#121212] to-[#080808] border border-[var(--sg-border)] flex flex-col items-center justify-center gap-2 p-4 ${aspectClass} ${className}`}
        role="img"
        aria-label={alt}
      >
        <Dumbbell className="h-8 w-8 text-[#E63946]" aria-hidden="true" />
        {title && (
          <span className="text-xs font-medium text-[var(--sg-text-secondary)] text-center">
            {title}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#111111] ${aspectClass} ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
