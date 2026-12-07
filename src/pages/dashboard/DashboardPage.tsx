import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Award,
  Calendar,
  CalendarDays,
  Cpu,
  History,
  Layers,
  MessageSquareCode,
  Play,
  SlidersHorizontal,
  Star,
  Target,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { LoadingState } from '../../components/common/LoadingState';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusIndicator } from '../../components/common/StatusIndicator';
import { useAppState } from '../../hooks/useAppState';
import { computeDashboardMetrics } from '../../utils/analytics';
import {
  computeWorkoutSummary,
  formatWeight,
  normalizeWorkoutExercises,
} from '../../utils/workoutValidation';

export default function DashboardPage() {
  const navigate = useNavigate();
  const {
    profile,
    profileLoading,
    activeWorkoutConfig,
    savedConfigs,
    workoutsLoading,
    setActiveWorkoutConfig,
    workoutCards,
    cardsLoading,
    activeWorkoutPlan,
    plansLoading,
    activeSession,
    startWorkoutSession,
    sessionMutating,
    workoutHistory,
    historyLoading,
    personalRecords,
    hardwareDevices,
    hardwareLoading,
    coachHealth,
    settings,
    pushToast,
  } = useAppState();

  const primaryHardwareDevice = hardwareDevices[0] ?? null;
  const primaryHardwareSimulated = Boolean(
    primaryHardwareDevice &&
      (primaryHardwareDevice.sensors.simulated ||
        primaryHardwareDevice.sensors.telemetrySource === 'WOKWI_SIMULATION' ||
        primaryHardwareDevice.firmwareVersion.toLowerCase().includes('wokwi-sim'))
  );

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  const metrics = useMemo(
    () =>
      computeDashboardMetrics({
        history: workoutHistory,
        weeklyTargetSessions: profile.goals.weeklyTargetSessions,
      }),
    [workoutHistory, profile.goals.weeklyTargetSessions]
  );

  const activeSummary = activeWorkoutConfig
    ? computeWorkoutSummary(activeWorkoutConfig)
    : null;
  const activeExercises = activeWorkoutConfig
    ? normalizeWorkoutExercises(activeWorkoutConfig)
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${profile.displayName}`}
        subtitle={`${todayFormatted} · ${profile.email ?? 'Authenticated Session'}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate('/cards')}>
              <Layers className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
              My Workout Cards
            </Button>
            <Button variant="primary" onClick={() => navigate('/live-workout')}>
              <Play className="h-4 w-4" aria-hidden="true" />
              {activeSession ? 'Resume Session' : 'Start Workout'}
            </Button>
          </>
        }
      />

      {/* Active Session Resume Callout */}
      {activeSession && (
        <div className="rounded-2xl bg-[#E63946]/15 border border-[#E63946]/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E63946]">
              {activeSession.status === 'PAUSED'
                ? 'Paused Workout Session'
                : 'Active Workout Session In Progress'}
            </p>
            <p className="text-base font-bold text-[var(--sg-text-primary)] mt-0.5">
              {activeSession.workoutName} · {activeSession.completedSetsCount}/
              {activeSession.totalPlannedSets} sets completed
            </p>
          </div>
          <Button variant="primary" size="md" onClick={() => navigate('/live-workout')}>
            <Play className="h-4 w-4" aria-hidden="true" />
            Return to Live Session
          </Button>
        </div>
      )}

      {/* Top Genuine Statistics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--sg-text-secondary)]">
              Completed Workouts
            </span>
            <Activity className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
            {historyLoading ? '...' : metrics.totalCompletedWorkouts}
          </p>
          <p className="mt-1 text-xs text-[var(--sg-text-secondary)]">
            {metrics.totalReps} total completed reps
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--sg-text-secondary)]">
              This Week Goal
            </span>
            <Target className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
            {profileLoading || historyLoading
              ? '...'
              : `${metrics.sessionsThisWeek} / ${profile.goals.weeklyTargetSessions}`}
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[var(--sg-bg-secondary)] overflow-hidden">
            <div
              className="h-full bg-[#E63946]"
              style={{ width: `${metrics.weeklyGoalPercent}%` }}
            />
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--sg-text-secondary)]">
              Total Lifted Volume
            </span>
            <Layers className="h-4 w-4 text-[var(--sg-text-secondary)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
            {historyLoading ? '...' : formatWeight(metrics.totalVolumeKg, settings.unit)}
          </p>
          <p className="mt-1 text-xs text-[var(--sg-text-secondary)]">
            Verified from completed sets
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--sg-text-secondary)]">
              Personal Records
            </span>
            <Award className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
            {personalRecords.length}
          </p>
          <p className="mt-1 text-xs text-[var(--sg-text-secondary)]">
            <Link to="/analytics" className="text-[#E63946] hover:text-[#FF4655]">
              View Analytics & PRs
            </Link>
          </p>
        </Card>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* My Workout Cards Quick Launch */}
          <Card>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[var(--sg-border)]">
              <div>
                <h2 className="text-lg font-semibold text-[var(--sg-text-primary)]">
                  My Workout Cards
                </h2>
                <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5">
                  Launch a saved multi-exercise card with an immutable session snapshot
                </p>
              </div>
              <Link
                to="/cards"
                className="text-xs font-semibold text-[#E63946] hover:text-[#FF4655] inline-flex items-center gap-1 whitespace-nowrap"
              >
                All Cards ({workoutCards.filter((c) => c.status !== 'archived').length})
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="pt-4">
              {cardsLoading ? (
                <LoadingState rows={2} label="Loading workout cards" />
              ) : workoutCards.filter((c) => c.status === 'active').length === 0 ? (
                <EmptyState
                  icon={Layers}
                  title="No active Workout Cards yet"
                  description="Create reusable Workout Cards with ordered exercises, notes, and 4-pin targets."
                  action={
                    <Button variant="primary" size="sm" onClick={() => navigate('/cards')}>
                      Open My Workout Cards
                    </Button>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[...workoutCards]
                    .filter((c) => c.status === 'active')
                    .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite))
                    .slice(0, 4)
                    .map((card) => (
                      <div
                        key={card.id}
                        className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {card.isFavorite && (
                              <Star
                                className="h-3.5 w-3.5 text-[#E63946] shrink-0"
                                fill="currentColor"
                                aria-hidden="true"
                              />
                            )}
                            <p className="text-sm font-semibold text-[var(--sg-text-primary)] truncate">
                              {card.name}
                            </p>
                          </div>
                          <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5 truncate font-mono tabular-nums">
                            {card.category} · {card.exercises.length} ex · ~
                            {card.estimatedDurationMinutes}m
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={Boolean(activeSession)}
                          loading={sessionMutating}
                          onClick={async () => {
                            try {
                              await startWorkoutSession({ card, executionMode: 'manual' });
                              navigate('/live-workout');
                            } catch (err) {
                              pushToast({
                                title: 'Unable to start card',
                                description: err instanceof Error ? err.message : 'Start failed.',
                                variant: 'error',
                              });
                            }
                          }}
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          Start
                        </Button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </Card>

          {/* Active Workout Plan */}
          <Card>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[var(--sg-border)]">
              <div>
                <h2 className="text-lg font-semibold text-[var(--sg-text-primary)]">
                  Active Workout Plan
                </h2>
                <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5">
                  Personal weekly training split and scheduled workout launch
                </p>
              </div>
              <Link
                to="/plans"
                className="text-xs font-semibold text-[#E63946] hover:text-[#FF4655] inline-flex items-center gap-1 whitespace-nowrap"
              >
                Manage Plans
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="pt-4">
              {plansLoading ? (
                <LoadingState rows={2} label="Loading active workout plan" />
              ) : !activeWorkoutPlan ? (
                <EmptyState
                  icon={CalendarDays}
                  title="No active workout plan"
                  description="Create a Push, Pull, Leg, or Custom plan from your saved workouts to track weekly execution."
                  action={
                    <Button variant="secondary" size="sm" onClick={() => navigate('/plans')}>
                      Create Workout Plan
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-base font-bold text-[var(--sg-text-primary)]">
                        {activeWorkoutPlan.planName}
                      </p>
                      <p className="text-xs text-[var(--sg-text-secondary)]">
                        {activeWorkoutPlan.splitType} ·{' '}
                        {activeWorkoutPlan.days.filter((d) => Boolean(d.completedSessionId)).length}
                        /{activeWorkoutPlan.days.length} completed
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeWorkoutPlan.days.slice(0, 4).map((day) => {
                      const workout = savedConfigs.find(
                        (w) => w.id === day.workoutId && !w.isDraft
                      );
                      return (
                        <div
                          key={day.dayId}
                          className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--sg-text-primary)] truncate">
                              {day.dayOfWeek} · {day.dayLabel}
                            </p>
                            <p className="text-[11px] text-[var(--sg-text-secondary)] truncate">
                              {day.completedSessionId ? 'Completed' : day.workoutName}
                            </p>
                          </div>
                          {workout && (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={Boolean(activeSession)}
                              loading={sessionMutating}
                              onClick={async () => {
                                try {
                                  await startWorkoutSession({
                                    workout,
                                    planId: activeWorkoutPlan.id,
                                    planDayId: day.dayId,
                                  });
                                  navigate('/live-workout');
                                } catch (err) {
                                  pushToast({
                                    title: 'Unable to launch session',
                                    description:
                                      err instanceof Error ? err.message : 'Start error',
                                    variant: 'error',
                                  });
                                }
                              }}
                            >
                              Start
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* Active Workout Configuration */}
          <Card>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[var(--sg-border)]">
              <div>
                <h2 className="text-lg font-semibold text-[var(--sg-text-primary)]">
                  Staged Workout Routine
                </h2>
                <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5">
                  Multi-exercise routine ready for manual tracking or future ESP32-C3 actuation
                </p>
              </div>
              <Link
                to="/workouts"
                className="text-xs font-semibold text-[#E63946] hover:text-[#FF4655] inline-flex items-center gap-1 whitespace-nowrap"
              >
                Workout Builder
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {workoutsLoading ? (
              <div className="pt-4">
                <LoadingState rows={2} label="Loading saved workouts" />
              </div>
            ) : activeWorkoutConfig && activeSummary ? (
              <div className="pt-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[var(--sg-text-primary)]">
                      {activeWorkoutConfig.workoutName}
                      {activeWorkoutConfig.isDraft ? ' (Draft)' : ''}
                    </h3>
                    <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5">
                      {activeExercises.length}{' '}
                      {activeExercises.length === 1 ? 'exercise' : 'exercises'} ·{' '}
                      {activeSummary.enabledPinCount} sets · {activeSummary.totalReps} reps ·{' '}
                      {formatWeight(activeSummary.totalVolumeKg, settings.unit)} planned volume
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={Boolean(activeWorkoutConfig.isDraft)}
                    onClick={() => navigate('/live-workout')}
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    {activeSession ? 'Open Live Screen' : 'Start Session'}
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {activeExercises.slice(0, 4).map((ex) => (
                    <div
                      key={ex.id}
                      className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3 text-xs"
                    >
                      <p className="font-semibold text-[var(--sg-text-primary)] truncate">
                        {ex.exerciseName}
                      </p>
                      <p className="text-[var(--sg-text-secondary)] mt-0.5">
                        {ex.pins.filter((p) => p.enabled).length} pins enabled · {ex.restSeconds}s
                        rest
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="pt-4">
                <EmptyState
                  icon={SlidersHorizontal}
                  title="No saved workouts yet"
                  description="Build your first single- or multi-exercise four-pin routine in Workout Builder."
                  action={
                    <Button variant="primary" size="sm" onClick={() => navigate('/workouts')}>
                      Configure First Workout
                    </Button>
                  }
                />
              </div>
            )}
          </Card>

          {/* Recently Saved Workouts */}
          <Card>
            <div className="flex items-center justify-between pb-4 border-b border-[var(--sg-border)]">
              <div>
                <h2 className="text-lg font-semibold text-[var(--sg-text-primary)]">
                  Saved Workouts ({savedConfigs.length})
                </h2>
                <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5">
                  Select a saved workout to edit or stage for execution
                </p>
              </div>
              <Calendar className="h-4 w-4 text-[var(--sg-text-secondary)]" aria-hidden="true" />
            </div>

            <div className="pt-4">
              {workoutsLoading ? (
                <LoadingState rows={2} label="Loading saved configurations" />
              ) : savedConfigs.length === 0 ? (
                <EmptyState
                  icon={Activity}
                  title="No saved workouts"
                  description="Your saved routines appear here once created in Workout Builder."
                />
              ) : (
                <div className="space-y-2.5">
                  {savedConfigs.slice(0, 4).map((config) => {
                    const sum = computeWorkoutSummary(config);
                    return (
                      <div
                        key={config.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--sg-text-primary)] truncate">
                            {config.workoutName}
                            {config.isDraft ? ' · Draft' : ''}
                          </p>
                          <p className="text-xs text-[var(--sg-text-secondary)]">
                            {sum.exerciseCount ?? 1} exercises · {sum.enabledPinCount} sets ·{' '}
                            {sum.totalReps} reps · {formatWeight(sum.totalVolumeKg, settings.unit)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setActiveWorkoutConfig(config);
                              navigate('/workouts');
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={Boolean(config.isDraft)}
                            onClick={() => {
                              setActiveWorkoutConfig(config);
                              navigate('/live-workout');
                            }}
                          >
                            Stage
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Right Column: Recent Activity, Top PRs, AI Coach */}
        <div className="space-y-6">
          <Card>
            <div className="flex items-center justify-between pb-3 border-b border-[var(--sg-border)]">
              <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                Recent Completed Sessions
              </h2>
              <Link
                to="/history"
                className="text-xs font-medium text-[#E63946] hover:text-[#FF4655]"
              >
                All History
              </Link>
            </div>
            <div className="pt-4">
              {workoutHistory.length === 0 ? (
                <EmptyState
                  icon={History}
                  title="No completed sessions yet"
                  description="Start a workout in Manual Tracking Mode to record your first completed session."
                />
              ) : (
                <div className="space-y-2">
                  {workoutHistory.slice(0, 4).map((rec) => (
                    <div
                      key={rec.id}
                      className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 py-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-[var(--sg-text-primary)] truncate">
                          {rec.workoutName}
                        </p>
                        <span className="text-[10px] text-amber-300 shrink-0">
                          {rec.executionMode === 'hardware' ? 'HW' : 'Manual'}
                        </span>
                      </div>
                      <p className="text-[var(--sg-text-secondary)] mt-0.5">
                        {rec.totalReps} reps · {formatWeight(rec.totalVolumeKg, settings.unit)} ·{' '}
                        {new Date(rec.completedAt).toLocaleDateString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between pb-3 border-b border-[var(--sg-border)]">
              <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                Recent Personal Records
              </h2>
              <Link
                to="/analytics"
                className="text-xs font-medium text-[#E63946] hover:text-[#FF4655]"
              >
                All PRs
              </Link>
            </div>
            <div className="pt-4">
              {personalRecords.length === 0 ? (
                <EmptyState
                  icon={Award}
                  title="No PRs yet"
                  description="Personal records unlock automatically upon completing exercise sets."
                />
              ) : (
                <div className="space-y-2">
                  {personalRecords.slice(0, 4).map((pr) => (
                    <div
                      key={pr.recordId}
                      className="flex items-center justify-between rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 py-2.5 text-xs"
                    >
                      <span className="font-medium text-[var(--sg-text-primary)] truncate">
                        {pr.exerciseName}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-[#E63946] shrink-0">
                        {formatWeight(pr.maxWeightKg, settings.unit)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between pb-3 border-b border-[var(--sg-border)]">
              <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                ESP32-C3 Controller
              </h2>
              <StatusIndicator
                variant={
                  !primaryHardwareDevice
                    ? 'neutral'
                    : primaryHardwareDevice.status === 'SAFETY_LOCKED' ||
                        primaryHardwareDevice.status === 'ERROR'
                      ? 'danger'
                      : primaryHardwareDevice.status === 'ONLINE'
                        ? primaryHardwareDevice.actuatorVerified && !primaryHardwareSimulated
                          ? 'success'
                          : 'warning'
                        : 'warning'
                }
                icon={
                  !primaryHardwareDevice || primaryHardwareDevice.status !== 'ONLINE'
                    ? 'offline'
                    : 'success'
                }
                label={
                  hardwareLoading
                    ? 'Syncing...'
                    : !primaryHardwareDevice
                      ? 'Not Paired'
                      : primaryHardwareDevice.status === 'ONLINE'
                        ? primaryHardwareSimulated
                          ? 'Online · Simulated'
                          : primaryHardwareDevice.actuatorVerified
                            ? 'Online · Verified'
                            : 'Online · Telemetry'
                        : primaryHardwareDevice.status
                }
              />
            </div>
            <div className="mt-3 space-y-2 text-xs text-[var(--sg-text-secondary)]">
              {primaryHardwareDevice ? (
                <>
                  <p className="font-semibold text-[var(--sg-text-primary)] truncate">
                    {primaryHardwareDevice.deviceName}{' '}
                    <span className="font-mono font-normal text-[var(--sg-text-secondary)]">
                      ({primaryHardwareDevice.deviceId})
                    </span>
                  </p>
                  <p className="font-mono tabular-nums">
                    RSSI:{' '}
                    {primaryHardwareDevice.wifiRssiDbm !== null
                      ? `${primaryHardwareDevice.wifiRssiDbm} dBm`
                      : 'N/A'}{' '}
                    · FW {primaryHardwareDevice.firmwareVersion}
                  </p>
                  {primaryHardwareSimulated && (
                    <p className="text-amber-300">
                      Simulated Wokwi telemetry active — physical motor actuation remains locked OFF.
                    </p>
                  )}
                </>
              ) : (
                <p className="leading-relaxed">
                  No ESP32-C3 controller paired yet. Pair a physical unit or Wokwi virtual ESP32-C3 to view live telemetry and safety interlocks.
                </p>
              )}
            </div>
            <div className="mt-4">
              <Button variant="secondary" fullWidth onClick={() => navigate('/machine-control')}>
                <Cpu className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
                {primaryHardwareDevice ? 'Open Machine Control' : 'Pair ESP32-C3'}
              </Button>
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between pb-3 border-b border-[var(--sg-border)]">
              <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                AI Fitness Coach
              </h2>
              <StatusIndicator
                variant={coachHealth?.configured ? 'success' : 'warning'}
                icon={coachHealth?.configured ? 'success' : 'info'}
                label={coachHealth?.configured ? 'Gemini Ready' : 'API Key Required'}
              />
            </div>
            <p className="mt-3 text-xs text-[var(--sg-text-secondary)] leading-relaxed">
              {coachHealth?.configured
                ? 'Gemini AI coaching, progression analysis, and pin recommendations are active using your real training logs.'
                : 'Gemini AI Coach backend is wired and waiting on GEMINI_API_KEY in server secrets.'}
            </p>
            <div className="mt-4">
              <Button variant="secondary" fullWidth onClick={() => navigate('/coach')}>
                <MessageSquareCode className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
                Open AI Coach
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
