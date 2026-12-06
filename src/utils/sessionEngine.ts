import { getMachineById } from '../constants/machines';
import {
  ExecutionMode,
  PersonalRecordItem,
  RecordedSetEntry,
  SessionCardSnapshot,
  SessionExerciseProgress,
  SessionStatus,
  WorkoutCard,
  WorkoutConfig,
  WorkoutHistoryExerciseSummary,
  WorkoutSession,
} from '../types';
import { buildImmutableCardSnapshot, cardToWorkoutConfig } from './workoutCards';
import { normalizeWorkoutExercises, validateWorkoutConfiguration } from './workoutValidation';

export const MIN_ACTUAL_REPS = 1;
export const MAX_ACTUAL_REPS = 100;
export const MAX_ACTUAL_WEIGHT_KG = 500;

export function isTerminalSessionStatus(status: SessionStatus): boolean {
  return status === 'COMPLETED' || status === 'CANCELLED';
}

export function isActiveSessionStatus(status: SessionStatus): boolean {
  return status === 'IN_PROGRESS' || status === 'PAUSED';
}

export function generateSessionId(): string {
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createInitialWorkoutSession(params: {
  sessionId?: string;
  workout?: WorkoutConfig;
  card?: WorkoutCard;
  executionMode?: ExecutionMode;
  planId?: string | null;
  planDayId?: string | null;
  startedAtIso?: string;
}): WorkoutSession {
  const { planId = null, planDayId = null } = params;
  const nowIso = params.startedAtIso ?? new Date().toISOString();

  let workout: WorkoutConfig;
  let sourceCardId: string | null = null;
  let sourceCardVersion: number | null = null;
  let sourceCardName: string | null = null;
  let configSnapshot: SessionCardSnapshot | null = null;

  if (params.card) {
    if (params.card.status === 'draft') {
      throw new Error('Cannot start a workout session from an incomplete draft workout card.');
    }
    if (params.card.status === 'archived') {
      throw new Error('Restore an archived workout card to active before starting a workout session.');
    }
    sourceCardId = params.card.id;
    sourceCardVersion = Math.max(1, Math.floor(params.card.version || 1));
    sourceCardName = params.card.name.trim();
    configSnapshot = buildImmutableCardSnapshot(params.card, nowIso);
    workout = cardToWorkoutConfig({
      ...params.card,
      exercises: configSnapshot.exercises,
    });
  } else if (params.workout) {
    workout = params.workout;
  } else {
    throw new Error('Provide a workout configuration or workout card to start a session.');
  }

  if (workout.isDraft) {
    throw new Error('Cannot start a workout session from an incomplete draft workout.');
  }

  const validation = validateWorkoutConfiguration(workout);
  if (!validation.valid) {
    throw new Error(
      validation.workoutNameError ||
        validation.machineError ||
        validation.generalError ||
        'Workout configuration must pass validation before starting a session.'
    );
  }

  const normalizedExercises = normalizeWorkoutExercises(workout);
  const executionMode: ExecutionMode = params.executionMode ?? 'manual';

  const exercises: SessionExerciseProgress[] = normalizedExercises
    .map((ex) => {
      const enabledPins = [...ex.pins]
        .filter((p) => p.enabled)
        .sort((a, b) => a.pinNumber - b.pinNumber);

      const sets: RecordedSetEntry[] = enabledPins.map((pin, idx) => ({
        setNumber: idx + 1,
        pinNumber: pin.pinNumber,
        targetWeightKg: pin.weightKg,
        targetReps: pin.targetReps,
        actualWeightKg: null,
        actualReps: null,
        completed: false,
        skipped: false,
        skippedAt: null,
        completedAt: null,
        executionMode,
      }));

      return {
        itemId: ex.id,
        exerciseId: ex.exerciseId,
        exerciseName: ex.exerciseName,
        machineId: ex.machineId,
        machineName: ex.machineName,
        targetMuscleGroup: ex.targetMuscleGroup,
        restSeconds: ex.restSeconds,
        ...(ex.notes && ex.notes.trim() ? { notes: ex.notes.trim() } : {}),
        sets,
      };
    })
    .filter((ex) => ex.sets.length > 0);

  if (exercises.length === 0) {
    throw new Error('Enable at least one selector pin set before starting a workout session.');
  }

  const totalPlannedSets = exercises.reduce((sum, ex) => sum + ex.sets.length, 0);

  return {
    id: params.sessionId ?? generateSessionId(),
    workoutId: workout.id || sourceCardId || 'custom-session',
    workoutName: workout.workoutName.trim(),
    category: workout.category ?? exercises[0].targetMuscleGroup,
    status: 'IN_PROGRESS',
    executionMode,
    planId,
    planDayId,
    sourceCardId,
    sourceCardVersion,
    sourceCardName,
    configSnapshot,
    startedAt: nowIso,
    pausedAt: null,
    completedAt: null,
    accumulatedActiveSeconds: 0,
    currentExerciseIndex: 0,
    currentSetIndex: 0,
    exercises,
    totalPlannedSets,
    completedSetsCount: 0,
    skippedSetsCount: 0,
    totalReps: 0,
    totalVolumeKg: 0,
    maxWeightKg: 0,
    updatedAt: nowIso,
  };
}

export function validateRecordedSetInput(params: {
  weightKg: number;
  reps: number;
  machineId?: string;
}): { valid: boolean; error?: string } {
  const { weightKg, reps, machineId } = params;

  if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > MAX_ACTUAL_WEIGHT_KG) {
    return {
      valid: false,
      error: `Recorded weight must be greater than 0 and up to ${MAX_ACTUAL_WEIGHT_KG} kg.`,
    };
  }

  if (machineId) {
    const machine = getMachineById(machineId);
    if (machine && (weightKg < machine.minWeightKg || weightKg > machine.maxWeightKg)) {
      return {
        valid: false,
        error: `Weight for ${machine.name} must stay between ${machine.minWeightKg} kg and ${machine.maxWeightKg} kg.`,
      };
    }
  }

  if (!Number.isInteger(reps) || reps < MIN_ACTUAL_REPS || reps > MAX_ACTUAL_REPS) {
    return {
      valid: false,
      error: `Completed repetitions must be a whole number between ${MIN_ACTUAL_REPS} and ${MAX_ACTUAL_REPS}.`,
    };
  }

  return { valid: true };
}

export function recomputeSessionTotals(exercises: SessionExerciseProgress[]): {
  completedSetsCount: number;
  skippedSetsCount: number;
  totalReps: number;
  totalVolumeKg: number;
  maxWeightKg: number;
} {
  let completedSetsCount = 0;
  let skippedSetsCount = 0;
  let totalReps = 0;
  let totalVolumeKg = 0;
  let maxWeightKg = 0;

  for (const ex of exercises) {
    for (const setItem of ex.sets) {
      if (setItem.skipped && !setItem.completed) {
        skippedSetsCount += 1;
        continue;
      }
      if (!setItem.completed) continue;
      const w = Number(setItem.actualWeightKg ?? 0);
      const r = Number(setItem.actualReps ?? 0);
      if (w <= 0 || r <= 0) continue;

      completedSetsCount += 1;
      totalReps += r;
      totalVolumeKg += w * r;
      if (w > maxWeightKg) maxWeightKg = w;
    }
  }

  return {
    completedSetsCount,
    skippedSetsCount,
    totalReps,
    totalVolumeKg: Math.round(totalVolumeKg * 10) / 10,
    maxWeightKg: Math.round(maxWeightKg * 10) / 10,
  };
}

export function findNextIncompleteCursor(
  exercises: SessionExerciseProgress[],
  afterExerciseIndex: number,
  afterSetIndex: number
): { exerciseIndex: number; setIndex: number } {
  const isOpen = (s: RecordedSetEntry) => !s.completed && !s.skipped;

  for (let ei = afterExerciseIndex; ei < exercises.length; ei++) {
    const startSet = ei === afterExerciseIndex ? afterSetIndex + 1 : 0;
    for (let si = startSet; si < exercises[ei].sets.length; si++) {
      if (isOpen(exercises[ei].sets[si])) {
        return { exerciseIndex: ei, setIndex: si };
      }
    }
  }
  for (let ei = 0; ei < exercises.length; ei++) {
    for (let si = 0; si < exercises[ei].sets.length; si++) {
      if (isOpen(exercises[ei].sets[si])) {
        return { exerciseIndex: ei, setIndex: si };
      }
    }
  }
  const lastEx = Math.max(0, exercises.length - 1);
  const lastSet = Math.max(0, (exercises[lastEx]?.sets.length ?? 1) - 1);
  return { exerciseIndex: lastEx, setIndex: lastSet };
}

export function recordSetInSession(params: {
  session: WorkoutSession;
  exerciseIndex: number;
  setIndex: number;
  actualWeightKg: number;
  actualReps: number;
  nowIso?: string;
}): WorkoutSession {
  const { session, exerciseIndex, setIndex, actualWeightKg, actualReps } = params;

  if (isTerminalSessionStatus(session.status)) {
    throw new Error('Cannot modify sets on a finalized workout session.');
  }

  const targetExercise = session.exercises[exerciseIndex];
  const targetSet = targetExercise?.sets[setIndex];
  if (!targetExercise || !targetSet) {
    throw new Error('Target exercise or set index does not exist in this session.');
  }

  const validation = validateRecordedSetInput({
    weightKg: actualWeightKg,
    reps: actualReps,
    machineId: targetExercise.machineId,
  });
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid set entry.');
  }

  const timestampIso = params.nowIso ?? new Date().toISOString();
  const nextExercises = session.exercises.map((ex, ei) => {
    if (ei !== exerciseIndex) return ex;
    return {
      ...ex,
      sets: ex.sets.map((s, si) =>
        si === setIndex
          ? {
              ...s,
              actualWeightKg: Math.round(actualWeightKg * 10) / 10,
              actualReps,
              completed: true,
              skipped: false,
              skippedAt: null,
              completedAt: timestampIso,
              executionMode: session.executionMode,
            }
          : s
      ),
    };
  });

  const totals = recomputeSessionTotals(nextExercises);
  const nextCursor = findNextIncompleteCursor(nextExercises, exerciseIndex, setIndex);

  return {
    ...session,
    exercises: nextExercises,
    currentExerciseIndex: nextCursor.exerciseIndex,
    currentSetIndex: nextCursor.setIndex,
    ...totals,
    updatedAt: timestampIso,
  };
}

export function skipSetInSession(params: {
  session: WorkoutSession;
  exerciseIndex: number;
  setIndex: number;
  nowIso?: string;
}): WorkoutSession {
  const { session, exerciseIndex, setIndex } = params;

  if (isTerminalSessionStatus(session.status)) {
    throw new Error('Cannot skip sets on a finalized workout session.');
  }

  const targetExercise = session.exercises[exerciseIndex];
  const targetSet = targetExercise?.sets[setIndex];
  if (!targetExercise || !targetSet) {
    throw new Error('Target exercise or set index does not exist in this session.');
  }

  const timestampIso = params.nowIso ?? new Date().toISOString();
  const nextExercises = session.exercises.map((ex, ei) => {
    if (ei !== exerciseIndex) return ex;
    return {
      ...ex,
      sets: ex.sets.map((s, si) =>
        si === setIndex
          ? {
              ...s,
              actualWeightKg: null,
              actualReps: null,
              completed: false,
              skipped: true,
              skippedAt: timestampIso,
              completedAt: null,
              executionMode: session.executionMode,
            }
          : s
      ),
    };
  });

  const totals = recomputeSessionTotals(nextExercises);
  const nextCursor = findNextIncompleteCursor(nextExercises, exerciseIndex, setIndex);

  return {
    ...session,
    exercises: nextExercises,
    currentExerciseIndex: nextCursor.exerciseIndex,
    currentSetIndex: nextCursor.setIndex,
    ...totals,
    updatedAt: timestampIso,
  };
}

export function skipExerciseInSession(params: {
  session: WorkoutSession;
  exerciseIndex: number;
  nowIso?: string;
}): WorkoutSession {
  const { session, exerciseIndex } = params;

  if (isTerminalSessionStatus(session.status)) {
    throw new Error('Cannot skip exercises on a finalized workout session.');
  }

  const targetExercise = session.exercises[exerciseIndex];
  if (!targetExercise) {
    throw new Error('Target exercise index does not exist in this session.');
  }

  const timestampIso = params.nowIso ?? new Date().toISOString();
  const nextExercises = session.exercises.map((ex, ei) => {
    if (ei !== exerciseIndex) return ex;
    return {
      ...ex,
      sets: ex.sets.map((s) =>
        s.completed
          ? s
          : {
              ...s,
              actualWeightKg: null,
              actualReps: null,
              completed: false,
              skipped: true,
              skippedAt: timestampIso,
              completedAt: null,
              executionMode: session.executionMode,
            }
      ),
    };
  });

  const totals = recomputeSessionTotals(nextExercises);
  const lastSetIdx = Math.max(0, targetExercise.sets.length - 1);
  const nextCursor = findNextIncompleteCursor(nextExercises, exerciseIndex, lastSetIdx);

  return {
    ...session,
    exercises: nextExercises,
    currentExerciseIndex: nextCursor.exerciseIndex,
    currentSetIndex: nextCursor.setIndex,
    ...totals,
    updatedAt: timestampIso,
  };
}

export function pauseWorkoutSession(
  session: WorkoutSession,
  elapsedActiveSeconds: number,
  nowIso = new Date().toISOString()
): WorkoutSession {
  if (session.status !== 'IN_PROGRESS') {
    throw new Error('Only an in-progress workout session can be paused.');
  }
  return {
    ...session,
    status: 'PAUSED',
    pausedAt: nowIso,
    accumulatedActiveSeconds: Math.max(0, Math.floor(elapsedActiveSeconds)),
    updatedAt: nowIso,
  };
}

export function resumeWorkoutSession(
  session: WorkoutSession,
  nowIso = new Date().toISOString()
): WorkoutSession {
  if (session.status !== 'PAUSED') {
    throw new Error('Only a paused workout session can be resumed.');
  }
  return {
    ...session,
    status: 'IN_PROGRESS',
    pausedAt: null,
    updatedAt: nowIso,
  };
}

export function cancelWorkoutSession(
  session: WorkoutSession,
  elapsedActiveSeconds: number,
  nowIso = new Date().toISOString()
): WorkoutSession {
  if (isTerminalSessionStatus(session.status)) {
    throw new Error('Workout session is already finalized.');
  }
  return {
    ...session,
    status: 'CANCELLED',
    pausedAt: null,
    completedAt: nowIso,
    accumulatedActiveSeconds: Math.max(0, Math.floor(elapsedActiveSeconds)),
    updatedAt: nowIso,
  };
}

export function finalizeWorkoutSession(
  session: WorkoutSession,
  elapsedActiveSeconds: number,
  completedAtIso = new Date().toISOString()
): {
  finalSession: WorkoutSession;
  exerciseSummaries: WorkoutHistoryExerciseSummary[];
} {
  if (session.status === 'COMPLETED') {
    throw new Error('Workout session has already been completed.');
  }
  if (session.status === 'CANCELLED') {
    throw new Error('Cannot complete a cancelled workout session.');
  }

  const totals = recomputeSessionTotals(session.exercises);
  if (totals.completedSetsCount === 0) {
    throw new Error('Record at least one completed set before finishing the workout.');
  }

  const exerciseSummaries: WorkoutHistoryExerciseSummary[] = session.exercises
    .map((ex) => {
      const doneSets = ex.sets.filter((s) => s.completed && (s.actualReps ?? 0) > 0);
      const skippedSets = ex.sets.filter((s) => !s.completed && s.skipped).length;
      const incompleteSets = ex.sets.length - doneSets.length - skippedSets;
      const exReps = doneSets.reduce((sum, s) => sum + (s.actualReps ?? 0), 0);
      const exVolume = doneSets.reduce(
        (sum, s) => sum + (s.actualWeightKg ?? 0) * (s.actualReps ?? 0),
        0
      );
      const exMaxWeight = doneSets.reduce(
        (max, s) => Math.max(max, s.actualWeightKg ?? 0),
        0
      );
      return {
        exerciseId: ex.exerciseId,
        exerciseName: ex.exerciseName,
        machineId: ex.machineId,
        machineName: ex.machineName,
        category: ex.targetMuscleGroup,
        completedSets: doneSets.length,
        skippedSets,
        incompleteSets,
        totalReps: exReps,
        totalVolumeKg: Math.round(exVolume * 10) / 10,
        maxWeightKg: Math.round(exMaxWeight * 10) / 10,
        sets: doneSets,
      };
    })
    .filter((summary) => summary.completedSets > 0);

  const finalSession: WorkoutSession = {
    ...session,
    status: 'COMPLETED',
    pausedAt: null,
    completedAt: completedAtIso,
    accumulatedActiveSeconds: Math.max(1, Math.floor(elapsedActiveSeconds)),
    ...totals,
    updatedAt: completedAtIso,
  };

  return { finalSession, exerciseSummaries };
}

export interface ComputedPRUpdate {
  recordId: string;
  exerciseId: string;
  exerciseName: string;
  machineId: string;
  category: SessionExerciseProgress['targetMuscleGroup'];
  maxWeightKg: number;
  maxReps: number;
  maxVolumeKg: number;
  maxSets: number;
  isNewOrImproved: boolean;
}

export function computeExercisePersonalRecordDeltas(
  session: WorkoutSession,
  existingByRecordId: Map<string, PersonalRecordItem>
): ComputedPRUpdate[] {
  if (session.status !== 'COMPLETED') {
    return [];
  }

  const updates: ComputedPRUpdate[] = [];

  for (const ex of session.exercises) {
    const doneSets = ex.sets.filter((s) => s.completed && (s.actualReps ?? 0) > 0);
    if (doneSets.length === 0) continue;

    const sessionWeight = doneSets.reduce(
      (max, s) => Math.max(max, s.actualWeightKg ?? 0),
      0
    );
    const sessionSingleSetReps = doneSets.reduce(
      (max, s) => Math.max(max, s.actualReps ?? 0),
      0
    );
    const sessionVolume = Math.round(
      doneSets.reduce(
        (sum, s) => sum + (s.actualWeightKg ?? 0) * (s.actualReps ?? 0),
        0
      ) * 10
    ) / 10;
    const sessionSets = doneSets.length;

    const recordId = ex.exerciseId;
    const prev = existingByRecordId.get(recordId);

    const nextWeight = Math.max(prev?.maxWeightKg ?? 0, sessionWeight);
    const nextReps = Math.max(prev?.maxReps ?? 0, sessionSingleSetReps);
    const nextVolume = Math.max(prev?.maxVolumeKg ?? 0, sessionVolume);
    const nextSets = Math.max(prev?.maxSets ?? 0, sessionSets);

    const isNewOrImproved =
      !prev ||
      nextWeight > prev.maxWeightKg ||
      nextReps > prev.maxReps ||
      nextVolume > prev.maxVolumeKg ||
      nextSets > prev.maxSets;

    updates.push({
      recordId,
      exerciseId: ex.exerciseId,
      exerciseName: ex.exerciseName,
      machineId: ex.machineId,
      category: ex.targetMuscleGroup,
      maxWeightKg: nextWeight,
      maxReps: nextReps,
      maxVolumeKg: nextVolume,
      maxSets: nextSets,
      isNewOrImproved,
    });
  }

  return updates;
}
