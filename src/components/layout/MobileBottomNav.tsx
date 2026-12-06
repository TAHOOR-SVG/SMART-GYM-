import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  CalendarDays,
  Dumbbell,
  Layers,
  LayoutDashboard,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import { MOBILE_BOTTOM_NAV } from '../../constants/navigation';

const MOBILE_ICONS = {
  LayoutDashboard,
  Layers,
  Dumbbell,
  SlidersHorizontal,
  CalendarDays,
  User,
} as const;

export function MobileBottomNav() {
  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[var(--sg-bg-secondary)]/95 backdrop-blur-md border-t border-[var(--sg-border)] grid grid-cols-5 items-center"
    >
      {MOBILE_BOTTOM_NAV.map((item) => {
        const Icon = MOBILE_ICONS[item.iconName as keyof typeof MOBILE_ICONS];
        return (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center h-full min-h-[44px] px-1 text-[10px] font-medium transition-colors ${
                isActive
                  ? 'text-[#E63946]'
                  : 'text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)]'
              }`
            }
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
            <span className="mt-0.5 truncate max-w-full">{item.shortLabel}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
