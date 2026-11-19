import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, Menu, User, WifiOff, X } from 'lucide-react';
import { ROUTE_TITLES } from '../../constants/navigation';
import { useAppState } from '../../hooks/useAppState';
import { BrandLogo } from '../common/BrandLogo';

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export function TopBar({ onOpenMobileMenu }: TopBarProps) {
  const { pathname } = useLocation();
  const { hardwareStatus, profile, settings } = useAppState();
  const [notifOpen, setNotifOpen] = useState(false);

  const pageTitle =
    pathname.startsWith('/machines/') && pathname !== '/machines'
      ? 'Machine Details'
      : ROUTE_TITLES[pathname] ?? 'SmartGym';

  return (
    <header className="sticky top-0 z-30 h-13 md:h-16 bg-[var(--sg-bg-secondary)]/95 backdrop-blur-md border-b border-[var(--sg-border)] px-4 md:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="md:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)] cursor-pointer"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <Link to="/dashboard" className="md:hidden">
          <BrandLogo />
        </Link>

        <span className="hidden md:inline-block text-sm font-semibold text-[var(--sg-text-primary)] truncate">
          {pageTitle}
        </span>
      </div>

      <div className="flex items-center gap-2 sm:gap-4 shrink-0">
        <Link
          to="/machine-control"
          className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] transition-colors whitespace-nowrap"
        >
          <WifiOff
            className={`h-3.5 w-3.5 ${
              hardwareStatus.connectionState === 'connected'
                ? 'text-emerald-400'
                : hardwareStatus.connectionState === 'safety_locked' ||
                    hardwareStatus.connectionState === 'error'
                  ? 'text-[#E63946]'
                  : 'text-amber-400'
            }`}
            aria-hidden="true"
          />
          <span>
            {hardwareStatus.connectionState === 'connected'
              ? 'ESP32-C3 Online'
              : hardwareStatus.connectionState === 'safety_locked'
                ? 'Safety Locked'
                : hardwareStatus.connectionState === 'connecting'
                  ? 'Connecting...'
                  : 'Not Connected'}
          </span>
        </Link>

        <span className="hidden lg:inline-block text-xs font-mono text-[var(--sg-text-secondary)] whitespace-nowrap">
          Unit: {settings.unit.toUpperCase()}
        </span>

        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Notifications"
            aria-expanded={notifOpen}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)] transition-colors cursor-pointer"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
          </button>

          {notifOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setNotifOpen(false)}
                aria-hidden="true"
              />
              <div
                role="region"
                aria-label="Notification center"
                className="absolute right-0 mt-2 w-72 sm:w-80 rounded-xl bg-[var(--sg-bg-card)] border border-[var(--sg-border)] shadow-2xl p-4 z-40"
              >
                <div className="flex items-center justify-between pb-3 border-b border-[var(--sg-border)]">
                  <h2 className="text-sm font-semibold text-[var(--sg-text-primary)]">
                    Notifications
                  </h2>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    aria-label="Close notifications"
                    className="p-1 text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="pt-3 space-y-3 text-xs">
                  <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3">
                    <p className="font-semibold text-[var(--sg-text-primary)]">
                      {hardwareStatus.machineStateLabel}
                    </p>
                    <p className="mt-1 text-[var(--sg-text-secondary)]">
                      {hardwareStatus.connectionState === 'connected'
                        ? `Controller ${hardwareStatus.deviceName ?? 'ESP32-C3'} streaming live telemetry.`
                        : 'Remote pin actuation remains safety-blocked until a paired ESP32-C3 sends live heartbeats and verified interlocks.'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3">
                    <p className="font-semibold text-[var(--sg-text-primary)]">
                      Firebase Cloud Sync Active
                    </p>
                    <p className="mt-1 text-[var(--sg-text-secondary)]">
                      Your profile, saved four-pin workouts, history, and coach messages sync to Cloud Firestore.
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        <Link
          to="/profile"
          aria-label="Open profile"
          className="inline-flex items-center gap-2 min-h-[40px] px-2.5 rounded-lg hover:bg-[var(--sg-bg-elevated)] transition-colors whitespace-nowrap"
        >
          <span className="h-7 w-7 rounded-full bg-[#E63946]/15 border border-[#E63946]/40 flex items-center justify-center text-[#E63946]">
            <User className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="hidden sm:inline text-sm font-medium text-[var(--sg-text-primary)] max-w-[110px] truncate">
            {profile.displayName}
          </span>
        </Link>
      </div>
    </header>
  );
}
