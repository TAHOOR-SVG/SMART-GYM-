import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Minus,
  Pause,
  Play,
  Plus,
  ShieldAlert,
  SkipForward,
  SlidersHorizontal,
  Square,
  Timer,
  XCircle,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusIndicator } from '../../components/common/StatusIndicator';
import { getMachineById } from '../../constants/machines';
import { useAppState } from '../../hooks/useAppState';
import { sendPinCommand } from '../../services/hardwareService';
import { ExecutionMode, WorkoutConfig } from '../../types';
import {
  MAX_ACTUAL_REPS,
  MIN_ACTUAL_REPS,
  validateRecordedSetInput,
} from '../../utils/sessionEngine';
import {
  KG_TO_LB,
  computeWorkoutSummary,
  convertWeight,
  formatDuration,
  formatWeight,
} from '../../utils/workoutValidation';

export default function LiveWorkoutPage() {
  const navigate = useNavigate();
  const {
    activeWorkoutConfig,
    savedConfigs,
    activeSession,
    sessionLoading,
    sessionMutating,
    sessionError,
    startWorkoutSession,
    logWorkoutSet,
    pauseActiveSession,
    resumeActiveSession,
    cancelActiveSession,
    completeActiveSession,
    hardwareDevices,
    refreshHardwareDevices,
    settings,
    pushToast,
  } = useAppState();

  const readyWorkouts = useMemo(
    () => savedConfigs.filter((w) => !w.isDraft),
    [savedConfigs]
  );

  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string>(
    activeWorkoutConfig && !activeWorkoutConfig.isDraft
      ? activeWorkoutConfig.id
      : readyWorkouts[0]?.id ?? ''
  );
  const [requestedExecutionMode, setRequestedExecutionMode] =
    useState<ExecutionMode>('manual');

  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [restSecondsRemaining, setRestSecondsRemaining] = useState<number>(0);
  const [selectedExerciseIdx, setSelectedExerciseIdx] = useState<number>(0);
  const [selectedSetIdx, setSelectedSetIdx] = useState<number>(0);

  const [weightInputDisplay, setWeightInputDisplay] = useState<string>('20');
  const [repsInput, setRepsInput] = useState<string>('8');
  const [setInputError, setSetInputError] = useState<string | null>(null);

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [completeModalOpen, setCompleteModalOpen] = useState(false);
  const [hardwareBlockedOpen, setHardwareBlockedOpen] = useState(false);
  const [hardwareDispatching, setHardwareDispatching] = useState(false);

  // Sync elapsedSeconds & cursor from activeSession when hydrated/updated
  useEffect(() => {
    if (!activeSession) {
      setElapsedSeconds(0);
      setRestSecondsRemaining(0);
      return;
    }
    setElapsedSeconds((prev) =>
      Math.max(prev, activeSession.accumulatedActiveSeconds || 0)
    );
    setSelectedExerciseIdx(activeSession.currentExerciseIndex);
    setSelectedSetIdx(activeSession.currentSetIndex);
  }, [
    activeSession?.id,
    activeSession?.currentExerciseIndex,
    activeSession?.currentSetIndex,
    activeSession?.accumulatedActiveSeconds,
  ]);

  // Active workout timer (runs only while IN_PROGRESS)
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'IN_PROGRESS') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeSession?.id, activeSession?.status]);

  // Built-in rest countdown timer
  useEffect(() => {
    if (restSecondsRemaining <= 0 || activeSession?.status === 'PAUSED') return;
    const timer = window.setInterval(() => {
      setRestSecondsRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [restSecondsRemaining, activeSession?.status]);

  const currentExercise = activeSession?.exercises[selectedExerciseIdx];
  const currentSet = currentExercise?.sets[selectedSetIdx];
  const currentMachine = currentExercise ? getMachineById(currentExercise.machineId) : undefined;

  useEffect(() => {
    if (!currentSet) return;
    const targetKg = currentSet.actualWeightKg ?? currentSet.targetWeightKg;
    const displayVal = convertWeight(targetKg, settings.unit);
    setWeightInputDisplay(String(displayVal));
    setRepsInput(String(currentSet.actualReps ?? currentSet.targetReps));
    setSetInputError(null);
  }, [
    activeSession?.id,
    selectedExerciseIdx,
    selectedSetIdx,
    currentSet?.pinNumber,
    settings.unit,
  ]);

  const stagedWorkout: WorkoutConfig | undefined = useMemo(() => {
    if (selectedWorkoutId) {
      const match = readyWorkouts.find((w) => w.id === selectedWorkoutId);
      if (match) return match;
    }
    if (activeWorkoutConfig && !activeWorkoutConfig.isDraft) {
      return activeWorkoutConfig;
    }
    return readyWorkouts[0];
  }, [selectedWorkoutId, readyWorkouts, activeWorkoutConfig]);

  // Evaluate hardware readiness for staged workout OR current exercise
  const targetMachineId = currentExercise?.machineId ?? stagedWorkout?.machineId ?? '';
  const matchingDevice = useMemo(
    () =>
      hardwareDevices.find((d) => d.machineId === targetMachineId) ??
      hardwareDevices[0] ??
      null,
    [hardwareDevices, targetMachineId]
  );

  const hardwareModePreflight = useMemo(() => {
    if (!matchingDevice) {
      return {
        ready: false,
        reason: 'No ESP32-C3 controller paired for this machine.',
      };
    }
    if (matchingDevice.machineId !== targetMachineId && targetMachineId) {
      return {
        ready: false,
        reason: `Paired controller "${matchingDevice.deviceName}" is bound to ${matchingDevice.machineId}, not ${targetMachineId}.`,
      };
    }
    if (matchingDevice.status !== 'ONLINE') {
      return {
        ready: false,
        reason: `Controller "${matchingDevice.deviceName}" is ${matchingDevice.status}.`,
      };
    }
    if (!matchingDevice.safety.safeToActuate) {
      return {
        ready: false,
        reason:
          matchingDevice.safety.blockingReasons[0] ??
          'Safety interlock prevents hardware actuation.',
      };
    }
    return { ready: true, reason: 'Hardware safety interlocks verified.' };
  }, [matchingDevice, targetMachineId]);

  if (sessionLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Live Workout Engine"
          subtitle="Syncing active workout session from Firestore."
        />
        <LoadingState rows={4} label="Checking active workout session" />
      </div>
    );
  }

  // Pre-session staging view when no session is IN_PROGRESS or PAUSED
  if (!activeSession) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Live Workout Session"
          subtitle="Start a guided session in Manual Tracking Mode or Hardware-Verified Mode (when ESP32-C3 safety gates pass)."
          actions={
            <StatusIndicator
              variant={hardwareModePreflight.ready ? 'success' : 'warning'}
              icon={hardwareModePreflight.ready ? 'ready' : 'offline'}
              label={
                hardwareModePreflight.ready
                  ? 'ESP32-C3 Verified & Ready'
                  : 'Manual Tracking Mode · Hardware Guard Active'
              }
            />
          }
        />

        {sessionError && <ErrorState title="Session Sync Error" message={sessionError} />}

        {readyWorkouts.length === 0 ? (
          <EmptyState
            icon={SlidersHorizontal}
            title="No ready workouts available"
            description="Create and save a validated (non-draft) workout configuration before starting a live workout session."
            action={
              <Button variant="primary" onClick={() => navigate('/workouts')}>
                Open Workout Builder
              </Button>
            }
          />
        ) : (
          <Card padding="lg" className="max-w-2xl space-y-5">
            {/* Execution Mode Selector */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--sg-text-secondary)]">
                Execution Mode
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRequestedExecutionMode('manual')}
                  className={`min-h-[56px] text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                    requestedExecutionMode === 'manual'
                      ? 'bg-[#E63946]/15 border-[#E63946]'
                      : 'bg-[var(--sg-bg-secondary)] border-[var(--sg-border)]'
                  }`}
                >
                  <p className="text-sm font-bold text-[var(--sg-text-primary)]">
                    Manual Tracking Mode
                  </p>
                  <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5">
                    Always available. Adjust physical pins yourself and log verified sets.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={!hardwareModePreflight.ready}
                  onClick={() => setRequestedExecutionMode('hardware')}
                  className={`min-h-[56px] text-left rounded-xl border p-3.5 transition-colors ${
                    !hardwareModePreflight.ready
                      ? 'opacity-65 cursor-not-allowed bg-[var(--sg-bg-secondary)] border-[var(--sg-border)]'
                      : requestedExecutionMode === 'hardware'
                        ? 'bg-emerald-950/30 border-emerald-500 cursor-pointer'
                        : 'bg-[var(--sg-bg-secondary)] border-[var(--sg-border)] cursor-pointer'
                  }`}
                >
                  <p className="text-sm font-bold text-[var(--sg-text-primary)]">
                    Hardware-Verified Mode
                  </p>
                  <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5">
                    {hardwareModePreflight.ready
                      ? 'ESP32-C3 online & safety-interlocked.'
                      : hardwareModePreflight.reason}
                  </p>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="stage-workout-select"
                className="block text-sm font-medium text-[var(--sg-text-primary)]"
              >
                Choose Saved Workout to Start
              </label>
              <select
                id="stage-workout-select"
                value={stagedWorkout?.id ?? ''}
                onChange={(e) => setSelectedWorkoutId(e.target.value)}
                className="w-full min-h-[46px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3.5 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
              >
                {readyWorkouts.map((w) => {
                  const s = computeWorkoutSummary(w);
                  return (
                    <option key={w.id} value={w.id}>
                      {w.workoutName} ({s.exerciseCount ?? 1} exercises · {s.enabledPinCount} sets)
                    </option>
                  );
                })}
              </select>
            </div>

            {stagedWorkout && (
              <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-4 space-y-2 text-xs">
                <p className="text-sm font-bold text-[var(--sg-text-primary)]">
                  {stagedWorkout.workoutName}
                </p>
                <p className="text-[var(--sg-text-secondary)]">
                  {computeWorkoutSummary(stagedWorkout).exerciseCount ?? 1} exercises ·{' '}
                  {computeWorkoutSummary(stagedWorkout).enabledPinCount} planned sets ·{' '}
                  {computeWorkoutSummary(stagedWorkout).totalReps} target reps ·{' '}
                  {formatWeight(computeWorkoutSummary(stagedWorkout).totalVolumeKg, settings.unit)}{' '}
                  planned volume
                </p>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                disabled={!stagedWorkout}
                loading={sessionMutating}
                onClick={async () => {
                  if (!stagedWorkout) return;
                  const modeToStart: ExecutionMode =
                    requestedExecutionMode === 'hardware' && hardwareModePreflight.ready
                      ? 'hardware'
                      : 'manual';
                  try {
                    await startWorkoutSession({
                      workout: stagedWorkout,
                      executionMode: modeToStart,
                    });
                    pushToast({
                      title: 'Workout session started',
                      description:
                        modeToStart === 'hardware'
                          ? 'Hardware-Verified Mode active. Pin changes require ESP32-C3 acknowledgement.'
                          : 'Manual Tracking Mode active. Log your completed sets below.',
                      variant: 'success',
                    });
                  } catch (err) {
                    pushToast({
                      title: 'Could not start session',
                      description: err instanceof Error ? err.message : 'Start failed.',
                      variant: 'error',
                    });
                  }
                }}
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                Start Workout Session
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={() => navigate('/workouts')}
              >
                Edit Routine
              </Button>
            </div>
          </Card>
        )}
      </div>
    );
  }

  const isPaused = activeSession.status === 'PAUSED';
  const isHardwareSession = activeSession.executionMode === 'hardware';
  const progressPercent = Math.round(
    (activeSession.completedSetsCount / Math.max(1, activeSession.totalPlannedSets)) * 100
  );

  const parseWeightKgFromInput = (): number => {
    const raw = Number(weightInputDisplay);
    if (!Number.isFinite(raw)) return Number.NaN;
    return settings.unit === 'lb' ? Math.round((raw / KG_TO_LB) * 10) / 10 : raw;
  };

  const stepWeightDisplay = (direction: -1 | 1) => {
    const stepKg = currentMachine?.incrementKg ?? 2.5;
    const currentKg = parseWeightKgFromInput();
    const safeKg = Number.isFinite(currentKg) ? currentKg : currentSet?.targetWeightKg ?? 20;
    const minKg = currentMachine?.minWeightKg ?? 2.5;
    const maxKg = currentMachine?.maxWeightKg ?? 500;
    const nextKg = Math.min(maxKg, Math.max(minKg, safeKg + direction * stepKg));
    setWeightInputDisplay(String(convertWeight(nextKg, settings.unit)));
    setSetInputError(null);
  };

  const stepReps = (direction: -1 | 1) => {
    const current = Number.parseInt(repsInput, 10);
    const safe = Number.isFinite(current) ? current : currentSet?.targetReps ?? 8;
    const next = Math.min(MAX_ACTUAL_REPS, Math.max(MIN_ACTUAL_REPS, safe + direction));
    setRepsInput(String(next));
    setSetInputError(null);
  };

  const handleDispatchPinHardware = async () => {
    if (!currentExercise || !currentSet) return;
    if (!hardwareModePreflight.ready || !matchingDevice) {
      setHardwareBlockedOpen(true);
      return;
    }

    const weightKg = parseWeightKgFromInput();
    const safeWeightKg = Number.isFinite(weightKg) ? weightKg : currentSet.targetWeightKg;
    setHardwareDispatching(true);
    try {
      const res = await sendPinCommand({
        deviceId: matchingDevice.deviceId,
        pinNumber: currentSet.pinNumber,
        weightKg: safeWeightKg,
        targetReps: currentSet.targetReps,
      });
      await refreshHardwareDevices();
      pushToast({
        title: `Hardware Pin ${currentSet.pinNumber} Command Sent`,
        description: `Command ${res.command.commandId} queued on ${matchingDevice.deviceName}.`,
        variant: 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Hardware command blocked',
        description: err instanceof Error ? err.message : 'Safety interlock rejected pin move.',
        variant: 'error',
      });
    } finally {
      setHardwareDispatching(false);
    }
  };

  const handleLogCurrentSet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentExercise || !currentSet || sessionMutating) return;
    if (isPaused) {
      setSetInputError('Resume the paused session before logging sets.');
      return;
    }

    const weightKg = parseWeightKgFromInput();
    const reps = Number(repsInput);
    const validation = validateRecordedSetInput({
      weightKg,
      reps,
      machineId: currentExercise.machineId,
    });
    if (!validation.valid) {
      setSetInputError(validation.error ?? 'Check recorded weight and reps.');
      return;
    }

    setSetInputError(null);
    try {
      const updated = await logWorkoutSet({
        exerciseIndex: selectedExerciseIdx,
        setIndex: selectedSetIdx,
        actualWeightKg: weightKg,
        actualReps: reps,
        elapsedActiveSeconds: elapsedSeconds,
      });

      const hasRemaining = updated.completedSetsCount < updated.totalPlannedSets;
      if (hasRemaining && currentExercise.restSeconds > 0) {
        setRestSecondsRemaining(currentExercise.restSeconds);
      }

      pushToast({
        title: `Set ${currentSet.setNumber} logged (${isHardwareSession ? 'Hardware' : 'Manual'})`,
        description: `${currentExercise.exerciseName}: ${formatWeight(weightKg, settings.unit)} × ${reps} reps`,
        variant: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save set to Firestore.';
      setSetInputError(msg);
    }
  };

  const handleConfirmComplete = async () => {
    if (sessionMutating) return;
    try {
      const result = await completeActiveSession(elapsedSeconds);
      setCompleteModalOpen(false);
      pushToast({
        title: 'Workout session completed',
        description: `Recorded ${result.completedSession.completedSetsCount} sets (${formatWeight(result.completedSession.totalVolumeKg, settings.unit)})${result.newPersonalRecordsCount > 0 ? ` · ${result.newPersonalRecordsCount} PR updated!` : '.'}`,
        variant: 'success',
      });
      navigate('/history');
    } catch (err) {
      setCompleteModalOpen(false);
      pushToast({
        title: 'Completion failed — your sets are safe',
        description: err instanceof Error ? err.message : 'Retry completing the workout.',
        variant: 'error',
      });
    }
  };

  const handleConfirmCancel = async () => {
    if (sessionMutating) return;
    try {
      await cancelActiveSession(elapsedSeconds);
      setCancelModalOpen(false);
      pushToast({
        title: 'Session cancelled',
        description: 'Cancelled sessions do not count toward history stats or personal records.',
        variant: 'info',
      });
      navigate('/dashboard');
    } catch (err) {
      pushToast({
        title: 'Cancel failed',
        description: err instanceof Error ? err.message : 'Unable to cancel session.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={activeSession.workoutName}
        subtitle={`Exercise ${selectedExerciseIdx + 1} of ${activeSession.exercises.length} · ${
          isHardwareSession ? 'Hardware-Verified Mode' : 'Manual Tracking Mode'
        }`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusIndicator
              variant={hardwareModePreflight.ready ? 'success' : 'warning'}
              icon={hardwareModePreflight.ready ? 'ready' : 'offline'}
              label={
                hardwareModePreflight.ready
                  ? 'ESP32-C3 Ready'
                  : 'Manual Tracking Mode · Hardware Guard Active'
              }
            />
            <span
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                isPaused
                  ? 'bg-amber-950/40 border-amber-500/40 text-amber-300'
                  : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
              }`}
            >
              {isPaused ? 'PAUSED' : 'IN PROGRESS'}
            </span>
          </div>
        }
      />

      {sessionError && <ErrorState title="Session Persistence Error" message={sessionError} />}

      {restSecondsRemaining > 0 && (
        <div
          role="status"
          className="rounded-2xl bg-[#181818] border border-[#E63946]/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <Timer className="h-5 w-5 text-[#E63946] shrink-0" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-[var(--sg-text-secondary)]">
                Rest Timer Between Sets
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
                {formatDuration(restSecondsRemaining)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setRestSecondsRemaining((prev) => prev + 15)}
            >
              +15s
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setRestSecondsRemaining(0)}
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
              Skip Rest
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          <Card padding="lg" className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--sg-border)]">
              <div>
                <p className="text-xs font-medium text-[#E63946]">
                  {currentExercise?.targetMuscleGroup} · {currentExercise?.machineName}
                </p>
                <h2 className="mt-0.5 text-2xl font-bold text-[var(--sg-text-primary)]">
                  {currentExercise?.exerciseName}
                </h2>
              </div>

              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-4 py-2.5">
                  <p className="text-[11px] text-[var(--sg-text-secondary)]">Session Time</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
                    {formatDuration(elapsedSeconds)}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-4 py-2.5">
                  <p className="text-[11px] text-[var(--sg-text-secondary)]">Logged Volume</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
                    {formatWeight(activeSession.totalVolumeKg, settings.unit)}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--sg-text-primary)]">
                  Overall Session Progress ({activeSession.completedSetsCount} /{' '}
                  {activeSession.totalPlannedSets} sets · {activeSession.totalReps} reps)
                </span>
                <span className="font-mono tabular-nums text-[var(--sg-text-secondary)]">
                  {progressPercent}%
                </span>
              </div>
              <div
                className="h-2.5 w-full rounded-full bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] overflow-hidden"
                role="progressbar"
                aria-valuenow={activeSession.completedSetsCount}
                aria-valuemin={0}
                aria-valuemax={activeSession.totalPlannedSets}
              >
                <div
                  className="h-full bg-[#E63946] transition-all duration-200"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {currentExercise && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[var(--sg-text-secondary)] uppercase tracking-wider">
                  Exercise Pin Sequence (Select Set)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {currentExercise.sets.map((setEntry, sIdx) => {
                    const isSelected = sIdx === selectedSetIdx;
                    const stateLabel = setEntry.completed
                      ? 'Completed'
                      : isSelected
                        ? 'Active'
                        : 'Next';

                    return (
                      <button
                        key={setEntry.pinNumber}
                        type="button"
                        onClick={() => setSelectedSetIdx(sIdx)}
                        className={`min-h-[82px] text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#E63946]/15 border-[#E63946]'
                            : setEntry.completed
                              ? 'bg-emerald-950/25 border-emerald-500/40'
                              : 'bg-[var(--sg-bg-secondary)] border-[var(--sg-border)]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold text-[var(--sg-text-primary)]">
                            Pin {setEntry.pinNumber}
                          </span>
                          <span
                            className={`font-semibold ${
                              setEntry.completed
                                ? 'text-emerald-400'
                                : isSelected
                                  ? 'text-[#E63946]'
                                  : 'text-[var(--sg-text-secondary)]'
                            }`}
                          >
                            {stateLabel}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
                          {setEntry.completed && setEntry.actualWeightKg !== null
                            ? `${formatWeight(setEntry.actualWeightKg, settings.unit)} × ${setEntry.actualReps}`
                            : `${formatWeight(setEntry.targetWeightKg, settings.unit)} × ${setEntry.targetReps}`}
                        </p>
                        <p className="text-[11px] text-[var(--sg-text-secondary)]">
                          {setEntry.completed
                            ? `Target: ${formatWeight(setEntry.targetWeightKg, settings.unit)} × ${setEntry.targetReps}`
                            : `Set ${setEntry.setNumber} target`}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {currentSet && (
              <form
                onSubmit={handleLogCurrentSet}
                className="rounded-2xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[var(--sg-text-primary)]">
                      Record Set {currentSet.setNumber} (Pin {currentSet.pinNumber})
                    </h3>
                    <p className="text-xs text-[var(--sg-text-secondary)]">
                      Target: {formatWeight(currentSet.targetWeightKg, settings.unit)} ×{' '}
                      {currentSet.targetReps} reps
                    </p>
                  </div>
                  {currentSet.completed && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Logged (tap Log to update)
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="actual-weight-input"
                      className="block text-xs font-medium text-[var(--sg-text-secondary)]"
                    >
                      Actual Weight ({settings.unit})
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => stepWeightDisplay(-1)}
                        aria-label="Decrease recorded weight"
                        className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl bg-[var(--sg-bg-card)] border border-[var(--sg-border)] text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)] cursor-pointer"
                      >
                        <Minus className="h-5 w-5" aria-hidden="true" />
                      </button>
                      <input
                        id="actual-weight-input"
                        type="number"
                        step="0.5"
                        min={1}
                        max={1100}
                        value={weightInputDisplay}
                        onChange={(e) => {
                          setWeightInputDisplay(e.target.value);
                          setSetInputError(null);
                        }}
                        className="flex-1 min-w-0 min-h-[48px] rounded-xl bg-[var(--sg-bg-card)] border border-[var(--sg-border)] px-3 text-center text-lg font-bold font-mono tabular-nums text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
                      />
                      <button
                        type="button"
                        onClick={() => stepWeightDisplay(1)}
                        aria-label="Increase recorded weight"
                        className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl bg-[var(--sg-bg-card)] border border-[var(--sg-border)] text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)] cursor-pointer"
                      >
                        <Plus className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="actual-reps-input"
                      className="block text-xs font-medium text-[var(--sg-text-secondary)]"
                    >
                      Actual Repetitions (1–100)
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => stepReps(-1)}
                        aria-label="Decrease recorded repetitions"
                        className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl bg-[var(--sg-bg-card)] border border-[var(--sg-border)] text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)] cursor-pointer"
                      >
                        <Minus className="h-5 w-5" aria-hidden="true" />
                      </button>
                      <input
                        id="actual-reps-input"
                        type="number"
                        step={1}
                        min={MIN_ACTUAL_REPS}
                        max={MAX_ACTUAL_REPS}
                        value={repsInput}
                        onChange={(e) => {
                          setRepsInput(e.target.value);
                          setSetInputError(null);
                        }}
                        className="flex-1 min-w-0 min-h-[48px] rounded-xl bg-[var(--sg-bg-card)] border border-[var(--sg-border)] px-3 text-center text-lg font-bold font-mono tabular-nums text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
                      />
                      <button
                        type="button"
                        onClick={() => stepReps(1)}
                        aria-label="Increase recorded repetitions"
                        className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl bg-[var(--sg-bg-card)] border border-[var(--sg-border)] text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)] cursor-pointer"
                      >
                        <Plus className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                {setInputError && (
                  <p role="alert" className="text-xs text-red-400">
                    {setInputError}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full sm:flex-1"
                    disabled={isPaused}
                    loading={sessionMutating}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {currentSet.completed ? 'Update Logged Set' : 'Log Completed Set'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="w-full sm:w-auto"
                    loading={hardwareDispatching}
                    onClick={() => void handleDispatchPinHardware()}
                  >
                    <Cpu className="h-4 w-4" aria-hidden="true" />
                    {hardwareModePreflight.ready
                      ? `Move Pin ${currentSet.pinNumber}`
                      : 'Pin Hardware (Blocked)'}
                  </Button>
                </div>
              </form>
            )}

            <div className="pt-3 border-t border-[var(--sg-border)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {isPaused ? (
                  <Button
                    variant="secondary"
                    size="md"
                    loading={sessionMutating}
                    onClick={() => resumeActiveSession()}
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Resume Session
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="md"
                    loading={sessionMutating}
                    onClick={() => pauseActiveSession(elapsedSeconds)}
                  >
                    <Pause className="h-4 w-4" aria-hidden="true" />
                    Pause Session
                  </Button>
                )}

                <Button
                  variant="ghost"
                  size="md"
                  onClick={() => setCancelModalOpen(true)}
                >
                  <XCircle className="h-4 w-4 text-red-400" aria-hidden="true" />
                  Cancel Session
                </Button>
              </div>

              <Button
                variant="primary"
                size="lg"
                disabled={activeSession.completedSetsCount === 0}
                loading={sessionMutating}
                onClick={() => setCompleteModalOpen(true)}
              >
                <Square className="h-4 w-4" aria-hidden="true" />
                Finish & Save Workout
              </Button>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <Card padding="lg" className="space-y-3">
            <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
              Workout Exercises ({activeSession.exercises.length})
            </h2>
            <div className="space-y-2.5">
              {activeSession.exercises.map((ex, eIdx) => {
                const doneCount = ex.sets.filter((s) => s.completed).length;
                const activeEx = eIdx === selectedExerciseIdx;
                return (
                  <button
                    key={ex.itemId}
                    type="button"
                    onClick={() => {
                      setSelectedExerciseIdx(eIdx);
                      const firstOpen = ex.sets.findIndex((s) => !s.completed);
                      setSelectedSetIdx(firstOpen >= 0 ? firstOpen : 0);
                    }}
                    className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                      activeEx
                        ? 'bg-[#E63946]/15 border-[#E63946]'
                        : 'bg-[var(--sg-bg-secondary)] border-[var(--sg-border)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--sg-text-primary)] truncate">
                        {eIdx + 1}. {ex.exerciseName}
                      </span>
                      <span
                        className={`text-xs font-mono tabular-nums ${
                          doneCount === ex.sets.length
                            ? 'text-emerald-400'
                            : 'text-[var(--sg-text-secondary)]'
                        }`}
                      >
                        {doneCount}/{ex.sets.length}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5">
                      {ex.machineName} · {ex.restSeconds}s rest
                    </p>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card padding="lg" className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--sg-text-primary)]">Hardware Interlock</span>
              <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden="true" />
            </div>
            <p className="text-[var(--sg-text-secondary)] leading-relaxed">
              {hardwareModePreflight.reason}
            </p>
            <Button
              variant="secondary"
              size="sm"
              fullWidth
              onClick={() => navigate('/machine-control')}
            >
              Open Machine Control
            </Button>
          </Card>
        </div>
      </div>

      {/* Hardware Disconnected / Interlock Guard Modal */}
      <Modal
        open={hardwareBlockedOpen}
        onClose={() => setHardwareBlockedOpen(false)}
        title="Hardware Actuation Blocked"
        description="Safety interlock prevented motor movement."
        footer={
          <>
            <Button variant="secondary" onClick={() => navigate('/machine-control')}>
              Open Machine Control
            </Button>
            <Button variant="primary" onClick={() => setHardwareBlockedOpen(false)}>
              Continue Manual Tracking
            </Button>
          </>
        }
      >
        <div className="flex items-start gap-3 text-sm text-[var(--sg-text-secondary)]">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            {hardwareModePreflight.reason} No physical weight-pin movement command was sent. Continue
            logging your sets manually.
          </p>
        </div>
      </Modal>

      {/* Complete Session Confirmation Modal */}
      <Modal
        open={completeModalOpen}
        onClose={() => setCompleteModalOpen(false)}
        title="Finish & Save Workout?"
        description="Save completed sets to Workout History and update Personal Records."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCompleteModalOpen(false)}>
              Back to Workout
            </Button>
            <Button
              variant="primary"
              loading={sessionMutating}
              onClick={handleConfirmComplete}
            >
              Confirm & Complete
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-[var(--sg-text-secondary)]">
          <p>
            You logged{' '}
            <span className="font-semibold text-[var(--sg-text-primary)]">
              {activeSession.completedSetsCount} of {activeSession.totalPlannedSets}
            </span>{' '}
            sets ({activeSession.totalReps} total reps ·{' '}
            {formatWeight(activeSession.totalVolumeKg, settings.unit)}) in{' '}
            {isHardwareSession ? 'Hardware-Verified Mode' : 'Manual Tracking Mode'}.
          </p>
          {activeSession.completedSetsCount < activeSession.totalPlannedSets && (
            <p className="text-xs text-amber-300">
              Note: Remaining unlogged sets will not be counted toward volume or personal records.
            </p>
          )}
        </div>
      </Modal>

      {/* Cancel Session Confirmation Modal */}
      <Modal
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Cancel Workout Session?"
        description="Cancelled sessions never count toward workout stats or personal records."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancelModalOpen(false)}>
              Keep Training
            </Button>
            <Button
              variant="danger"
              loading={sessionMutating}
              onClick={handleConfirmCancel}
            >
              Cancel Session
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--sg-text-secondary)] leading-relaxed">
          Your session will be marked as CANCELLED in Firestore for audit clarity, and no
          workout history entry or PR update will be created.
        </p>
      </Modal>
    </div>
  );
}
