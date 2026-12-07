import React, { Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';
import { LoadingState } from '../components/common/LoadingState';
import { AppShell } from '../components/layout/AppShell';
import { lazyRoute } from '../utils/lazyRoute';

const SplashPage = lazyRoute(() => import('../pages/auth/SplashPage'), 'splash');
const LoginPage = lazyRoute(() => import('../pages/auth/LoginPage'), 'login');
const SignupPage = lazyRoute(() => import('../pages/auth/SignupPage'), 'signup');
const DashboardPage = lazyRoute(() => import('../pages/dashboard/DashboardPage'), 'dashboard');
const WorkoutCardsPage = lazyRoute(() => import('../pages/cards/WorkoutCardsPage'), 'cards');
const MachineLibraryPage = lazyRoute(() => import('../pages/machines/MachineLibraryPage'), 'machines');
const MachineDetailsPage = lazyRoute(() => import('../pages/machines/MachineDetailsPage'), 'machine-details');
const WorkoutConfigPage = lazyRoute(() => import('../pages/workouts/WorkoutConfigPage'), 'workouts');
const WorkoutPlansPage = lazyRoute(() => import('../pages/plans/WorkoutPlansPage'), 'plans');
const LiveWorkoutPage = lazyRoute(() => import('../pages/workouts/LiveWorkoutPage'), 'live-workout');
const MachineControlPage = lazyRoute(() => import('../pages/workouts/MachineControlPage'), 'machine-control');
const WorkoutHistoryPage = lazyRoute(() => import('../pages/history/WorkoutHistoryPage'), 'history');
const AnalyticsPage = lazyRoute(() => import('../pages/analytics/AnalyticsPage'), 'analytics');
const AICoachPage = lazyRoute(() => import('../pages/coach/AICoachPage'), 'coach');
const ProfilePage = lazyRoute(() => import('../pages/profile/ProfilePage'), 'profile');
const SettingsPage = lazyRoute(() => import('../pages/settings/SettingsPage'), 'settings');
const NotFoundPage = lazyRoute(() => import('../pages/errors/NotFoundPage'), 'not-found');

function ShellRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <AppShell>
        <Suspense fallback={<LoadingState rows={4} label="Loading SmartGym view" />}>
          {children}
        </Suspense>
      </AppShell>
    </ProtectedRoute>
  );
}

function AuthRoute({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#080808] flex items-center justify-center p-6">
          <div className="w-full max-w-md">
            <LoadingState rows={2} label="Loading SmartGym" />
          </div>
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <AuthRoute>
            <SplashPage />
          </AuthRoute>
        }
      />
      <Route
        path="/login"
        element={
          <AuthRoute>
            <LoginPage />
          </AuthRoute>
        }
      />
      <Route
        path="/signup"
        element={
          <AuthRoute>
            <SignupPage />
          </AuthRoute>
        }
      />

      <Route
        path="/dashboard"
        element={
          <ShellRoute>
            <DashboardPage />
          </ShellRoute>
        }
      />
      <Route
        path="/cards"
        element={
          <ShellRoute>
            <WorkoutCardsPage />
          </ShellRoute>
        }
      />
      <Route
        path="/machines"
        element={
          <ShellRoute>
            <MachineLibraryPage />
          </ShellRoute>
        }
      />
      <Route
        path="/machines/:id"
        element={
          <ShellRoute>
            <MachineDetailsPage />
          </ShellRoute>
        }
      />
      <Route
        path="/workouts"
        element={
          <ShellRoute>
            <WorkoutConfigPage />
          </ShellRoute>
        }
      />
      <Route
        path="/plans"
        element={
          <ShellRoute>
            <WorkoutPlansPage />
          </ShellRoute>
        }
      />
      <Route
        path="/live-workout"
        element={
          <ShellRoute>
            <LiveWorkoutPage />
          </ShellRoute>
        }
      />
      <Route
        path="/machine-control"
        element={
          <ShellRoute>
            <MachineControlPage />
          </ShellRoute>
        }
      />
      <Route
        path="/history"
        element={
          <ShellRoute>
            <WorkoutHistoryPage />
          </ShellRoute>
        }
      />
      <Route
        path="/analytics"
        element={
          <ShellRoute>
            <AnalyticsPage />
          </ShellRoute>
        }
      />
      <Route
        path="/coach"
        element={
          <ShellRoute>
            <AICoachPage />
          </ShellRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ShellRoute>
            <ProfilePage />
          </ShellRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ShellRoute>
            <SettingsPage />
          </ShellRoute>
        }
      />

      <Route
        path="*"
        element={
          <AuthRoute>
            <NotFoundPage />
          </AuthRoute>
        }
      />
    </Routes>
  );
}
