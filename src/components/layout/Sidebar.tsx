import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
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
} from 'lucide-react';
import { DESKTOP_SIDEBAR_NAV, NavRouteItem } from '../../constants/navigation';
import { useAppState } from '../../hooks/useAppState';
import { BrandLogo } from '../common/BrandLogo';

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

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function Sidebar({ collapsed, onToggleCollapse }: SidebarProps) {
  const { hardwareStatus } = useAppState();
  const isOnline = hardwareStatus.connectionState === 'connected';
  const isLocked = hardwareStatus.connectionState === 'safety_locked';

  return (
    <aside
      aria-label="Primary navigation"
      className={`hidden md:flex flex-col shrink-0 border-r border-[var(--sg-border)] bg-[var(--sg-bg-secondary)] transition-[width] duration-200 ${
        collapsed ? 'w-[76px]' : 'w-[248px]'
      }`}
    >
      <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--sg-border)]">
        <NavLink
          to="/dashboard"
          aria-label="SmartGym Dashboard"
          className="focus-visible:outline-2 focus-visible:outline-[#E63946] rounded-md"
        >
          <BrandLogo compact={collapsed} />
        </NavLink>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)] transition-colors cursor-pointer"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
        {DESKTOP_SIDEBAR_NAV.map((item) => {
          const Icon = ICON_MAP[item.iconName];
          return (
            <NavLink
              key={item.path}
              to={item.path}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 min-h-[42px] px-3 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-[#E63946] text-white'
                    : 'text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)]'
                } ${collapsed ? 'justify-center px-0' : ''}`
              }
            >
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[var(--sg-border)]">
        <div
          className={`rounded-lg bg-[var(--sg-bg-card)] border border-[var(--sg-border)] px-3 py-2.5 ${
            collapsed ? 'text-center px-1' : ''
          }`}
        >
          {collapsed ? (
            <span
              className={`text-[11px] font-mono ${
                isOnline ? 'text-emerald-400' : isLocked ? 'text-[#E63946]' : 'text-[var(--sg-text-secondary)]'
              }`}
              title={hardwareStatus.machineStateLabel}
            >
              {isOnline ? 'ON' : isLocked ? 'LOCK' : 'OFF'}
            </span>
          ) : (
            <div>
              <p className="text-xs font-semibold text-[var(--sg-text-primary)]">
                ESP32-C3 Controller
              </p>
              <p
                className={`text-xs mt-0.5 truncate ${
                  isOnline
                    ? 'text-emerald-400'
                    : isLocked
                      ? 'text-[#E63946]'
                      : 'text-[var(--sg-text-secondary)]'
                }`}
              >
                {hardwareStatus.machineStateLabel}
              </p>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
