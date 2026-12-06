import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  Cpu,
  Dumbbell,
  History,
  Layers,
  LayoutDashboard,
  MessageSquareCode,
  Play,
  Settings,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import { DESKTOP_SIDEBAR_NAV, NavRouteItem } from '../../constants/navigation';
import { useAppState } from '../../hooks/useAppState';
import { BrandLogo } from '../common/BrandLogo';
import { ToastContainer } from '../common/ToastContainer';
import { MobileBottomNav } from './MobileBottomNav';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

const ICON_MAP: Record<NavRouteItem['iconName'], React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Layers,
  Dumbbell,
  SlidersHorizontal,
  CalendarDays,
  Play,
  Cpu,
  History,
  BarChart3,
  MessageSquareCode,
  User,
  Settings,
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { sidebarCollapsed, setSidebarCollapsed } = useAppState();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-[var(--sg-bg-main)] text-[var(--sg-text-primary)]">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      {/* Mobile slide-over drawer for secondary routes */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="All SmartGym sections">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full bg-[var(--sg-bg-secondary)] border-r border-[var(--sg-border)] flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--sg-border)]">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {DESKTOP_SIDEBAR_NAV.map((item) => {
                const Icon = ICON_MAP[item.iconName];
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 min-h-[44px] px-3.5 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[#E63946] text-white'
                          : 'text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)]'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10">
          {children}
        </main>
      </div>

      <MobileBottomNav />
      <ToastContainer />
    </div>
  );
}
