import React from 'react';
import { Info, WifiOff } from 'lucide-react';
import { PENDING_INTEGRATIONS, PendingIntegrationDescriptor } from '../../services/pendingIntegrations';

export interface IntegrationPendingBannerProps {
  integration: PendingIntegrationDescriptor['id'];
  className?: string;
  compact?: boolean;
}

export function IntegrationPendingBanner({
  integration,
  className = '',
  compact = false,
}: IntegrationPendingBannerProps) {
  const info = PENDING_INTEGRATIONS[integration];
  const Icon = integration === 'hardware' ? WifiOff : Info;

  return (
    <div
      className={`rounded-xl border border-amber-500/25 bg-amber-500/8 px-4 ${
        compact ? 'py-3' : 'py-3.5'
      } flex items-start gap-3 ${className}`}
      role="status"
    >
      <Icon className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="min-w-0 text-xs sm:text-sm">
        <p className="font-semibold text-[var(--sg-text-primary)]">
          {info.statusLabel}
          <span className="font-normal text-[var(--sg-text-secondary)]"> · {info.stage}</span>
        </p>
        {!compact && (
          <p className="mt-0.5 text-xs text-[var(--sg-text-secondary)] leading-relaxed">
            {info.description}
          </p>
        )}
      </div>
    </div>
  );
}
