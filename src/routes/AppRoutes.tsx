import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';
import { LoadingState } from '../components/common/LoadingState';
import { AppShell } from '../components/layout/AppShell';

const SplashPage = lazy(() => import('../pages/auth/SplashPage'));
const LoginPage = lazy(() => import('../pages/auth/LoginPage'));
const SignupPage = lazy(() => import('../pages/auth/SignupPage'));
const DashboardPage = lazy(() => import('../pages/dashboard/DashboardPage'));
const MachineLibraryPage = lazy(() => import('../pages/machines/MachineLibraryPage'));
const MachineDetailsPage = lazy(() => import('../pages/machines/MachineDetailsPage'));
const WorkoutConfigPage = lazy(() => import('../pages/workouts/WorkoutConfigPage'));
const WorkoutPlansPage = lazy(() => import('../pages/plans/WorkoutPlansPage'));
const LiveWorkoutPage = lazy(() => import('../pages/workouts/LiveWorkoutPage'));
const MachineControlPage = lazy(() => import('../pages/workouts/MachineControlPage'));
const WorkoutHistoryPage = lazy(() => import('../pages/history/WorkoutHistoryPage'));
const AnalyticsPage = lazy(() => import('../pages/analytics/AnalyticsPage'));
const AICoachPage = lazy(() => import('../pages/coach/AICoachPage'));
const ProfilePage = lazy(() => import('../pages/profile/ProfilePage'));
const SettingsPage = lazy(() => import('../pages/settings/SettingsPage'));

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

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
