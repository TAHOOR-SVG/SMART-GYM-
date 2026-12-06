export interface NavRouteItem {
  path: string;
  label: string;
  shortLabel: string;
  iconName:
    | 'LayoutDashboard'
    | 'Layers'
    | 'Dumbbell'
    | 'SlidersHorizontal'
    | 'CalendarDays'
    | 'Play'
    | 'Cpu'
    | 'History'
    | 'BarChart3'
    | 'MessageSquareCode'
    | 'User'
    | 'Settings';
}

export const DESKTOP_SIDEBAR_NAV: ReadonlyArray<NavRouteItem> = [
  { path: '/dashboard', label: 'Dashboard', shortLabel: 'Home', iconName: 'LayoutDashboard' },
  { path: '/cards', label: 'My Workout Cards', shortLabel: 'Cards', iconName: 'Layers' },
  { path: '/machines', label: 'Exercises & Machines', shortLabel: 'Machines', iconName: 'Dumbbell' },
  { path: '/workouts', label: 'Workout Builder', shortLabel: 'Workouts', iconName: 'SlidersHorizontal' },
  { path: '/plans', label: 'Workout Plans', shortLabel: 'Plans', iconName: 'CalendarDays' },
  { path: '/live-workout', label: 'Live Workout', shortLabel: 'Live', iconName: 'Play' },
  { path: '/machine-control', label: 'Machine Control', shortLabel: 'Control', iconName: 'Cpu' },
  { path: '/history', label: 'History', shortLabel: 'History', iconName: 'History' },
  { path: '/analytics', label: 'Analytics', shortLabel: 'Analytics', iconName: 'BarChart3' },
  { path: '/coach', label: 'AI Coach', shortLabel: 'AI Coach', iconName: 'MessageSquareCode' },
  { path: '/profile', label: 'Profile', shortLabel: 'Profile', iconName: 'User' },
  { path: '/settings', label: 'Settings', shortLabel: 'Settings', iconName: 'Settings' },
];

export const MOBILE_BOTTOM_NAV: ReadonlyArray<NavRouteItem> = [
  { path: '/dashboard', label: 'Home', shortLabel: 'Home', iconName: 'LayoutDashboard' },
  { path: '/cards', label: 'My Cards', shortLabel: 'Cards', iconName: 'Layers' },
  { path: '/workouts', label: 'Workout', shortLabel: 'Workout', iconName: 'SlidersHorizontal' },
  { path: '/plans', label: 'Plans', shortLabel: 'Plans', iconName: 'CalendarDays' },
  { path: '/profile', label: 'Profile', shortLabel: 'Profile', iconName: 'User' },
];

export const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/cards': 'My Workout Cards',
  '/machines': 'Machine & Exercise Library',
  '/workouts': 'Workout Builder',
  '/plans': 'Personal Workout Plans',
  '/live-workout': 'Live Workout',
  '/machine-control': 'Machine Control',
  '/history': 'Workout History',
  '/analytics': 'Analytics & Progress',
  '/coach': 'AI Fitness Coach',
  '/profile': 'Athlete Profile',
  '/settings': 'Settings',
};
