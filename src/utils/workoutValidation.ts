import { getExerciseById } from '../constants/exercises';
import { getMachineById } from '../constants/machines';
import {
  Exercise,
  ExerciseValidationError,
  Machine,
  PinNumber,
  PinValidationError,
  SelectorPinConfig,
  WeightUnit,
  WorkoutConfig,
  WorkoutExerciseConfig,
  WorkoutSummary,
  WorkoutValidationResult,
} from '../types';

export const KG_TO_LB = 2.20462;
export const MIN_REPS = 1;
export const MAX_REPS = 50;
export const MIN_REST_SECONDS = 0;
export const MAX_REST_SECONDS = 600;
export const MAX_EXERCISES_PER_WORKOUT = 12;

export function convertWeight(weightKg: number, unit: WeightUnit): number {
  if (unit === 'kg') {
    return Number(weightKg.toFixed(1));
  }
  return Math.round(weightKg * KG_TO_LB * 10) / 10;
}

export function formatWeight(weightKg: number, unit: WeightUnit): string {
  const converted = convertWeight(weightKg, unit);
  return `${converted} ${unit}`;
}

export function formatDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function normalizeWorkoutExercises(config: WorkoutConfig): WorkoutExerciseConfig[] {
  if (config.exercises && config.exercises.length > 0) {
    return config.exercises;
  }

  const machine = getMachineById(config.machineId);
  if (!machine) return [];

  return [
    {
      id: `item-${config.id || 'primary'}`,
      exerciseId: config.machineId,
      exerciseName: machine.name,
      machineId: machine.id,
      machineName: machine.name,
      targetMuscleGroup: machine.category,
      restSeconds: 90,
      pins: config.pins,
    },
  ];
}

export function validateSelectorPin(
  pin: SelectorPinConfig,
  machine: Machine
): PinValidationError | null {
  if (!pin.enabled) {
    return null;
  }

  let weightError: string | undefined;
  let repsError: string | undefined;

  if (!Number.isFinite(pin.weightKg) || !machine.resistanceCatalogueKg.includes(pin.weightKg)) {
    weightError = `Select a supported weight (${machine.minWeightKg}–${machine.maxWeightKg} kg).`;
  }

  if (
    !Number.isInteger(pin.targetReps) ||
    pin.targetReps < MIN_REPS ||
    pin.targetReps > MAX_REPS
  ) {
    repsError = `Repetitions must be a whole number between ${MIN_REPS} and ${MAX_REPS}.`;
  }

  if (weightError || repsError) {
    return {
      pinNumber: pin.pinNumber,
      weightError,
      repsError,
    };
  }

  return null;
}

export function validateWorkoutConfiguration(
  config: WorkoutConfig,
  fallbackMachine?: Machine | undefined
): WorkoutValidationResult {
  const emptyPinErrors: Record<PinNumber, PinValidationError> = {
    1: { pinNumber: 1 },
    2: { pinNumber: 2 },
    3: { pinNumber: 3 },
    4: { pinNumber: 4 },
  };

  let workoutNameError: string | undefined;
  let machineError: string | undefined;
  let generalError: string | undefined;

  const trimmedName = config.workoutName.trim();
  if (trimmedName.length < 2) {
    workoutNameError = 'Workout name must be at least 2 characters.';
  } else if (trimmedName.length > 60) {
    workoutNameError = 'Workout name cannot exceed 60 characters.';
  }

  const isMultiExercise = Boolean(config.exercises && config.exercises.length > 0);
  const exerciseErrors: Record<string, ExerciseValidationError> = {};

  if (isMultiExercise && config.exercises) {
    if (config.exercises.length === 0) {
      generalError = 'Add at least one exercise to build a workout.';
    } else if (config.exercises.length > MAX_EXERCISES_PER_WORKOUT) {
      generalError = `A single workout cannot exceed ${MAX_EXERCISES_PER_WORKOUT} exercises.`;
    }

    const seenExerciseIds = new Set<string>();
    let anyExerciseError = false;

    for (const item of config.exercises) {
      const itemPinErrors: Record<PinNumber, PinValidationError> = {
        1: { pinNumber: 1 },
        2: { pinNumber: 2 },
        3: { pinNumber: 3 },
        4: { pinNumber: 4 },
      };
      const machine = getMachineById(item.machineId);
      const exercise = getExerciseById(item.exerciseId);

      let itemExerciseError: string | undefined;
      let itemRestError: string | undefined;
      let itemGeneralError: string | undefined;

      if (!machine) {
        itemExerciseError = 'Select a valid SmartGym machine for this exercise.';
      } else if (seenExerciseIds.has(item.exerciseId)) {
        itemExerciseError = `${item.exerciseName || exercise?.name || item.exerciseId} is already added to this workout.`;
      }
      seenExerciseIds.add(item.exerciseId);

      if (
        !Number.isInteger(item.restSeconds) ||
        item.restSeconds < MIN_REST_SECONDS ||
        item.restSeconds > MAX_REST_SECONDS
      ) {
        itemRestError = `Rest interval must be between ${MIN_REST_SECONDS} and ${MAX_REST_SECONDS} seconds.`;
      }

      const enabledPins = item.pins.filter((p) => p.enabled);
      if (enabledPins.length === 0) {
        itemGeneralError = 'Enable at least one selector pin for this exercise.';
      }

      let hasItemPinError = false;
      if (machine) {
        for (const pin of item.pins) {
          const pinErr = validateSelectorPin(pin, machine);
          if (pinErr) {
            itemPinErrors[pin.pinNumber] = pinErr;
            hasItemPinError = true;
          }
        }
      }

      if (itemExerciseError || itemRestError || itemGeneralError || hasItemPinError) {
        anyExerciseError = true;
      }

      exerciseErrors[item.id] = {
        itemId: item.id,
        exerciseError: itemExerciseError,
        restError: itemRestError,
        generalError: itemGeneralError,
        pinErrors: itemPinErrors,
      };
    }

    // Mirror first exercise's pin errors for backward compatibility
    const first = config.exercises[0];
    if (first && exerciseErrors[first.id]) {
      Object.assign(emptyPinErrors, exerciseErrors[first.id].pinErrors);
    }

    const valid =
      !workoutNameError && !machineError && !generalError && !anyExerciseError;

    return {
      valid,
      workoutNameError,
      machineError,
      generalError,
      pinErrors: emptyPinErrors,
      exerciseErrors,
    };
  }

  // Legacy single-exercise validation path (preserved for backward compatibility)
  const resolvedMachine = fallbackMachine ?? getMachineById(config.machineId);
  if (!resolvedMachine) {
    machineError = 'Select a valid machine from the SmartGym catalogue.';
  }

  const enabledPins = config.pins.filter((p) => p.enabled);
  if (enabledPins.length === 0) {
    generalError = 'Enable at least one selector pin to build a workout sequence.';
  }

  let hasPinError = false;
  if (resolvedMachine) {
    for (const pin of config.pins) {
      const error = validateSelectorPin(pin, resolvedMachine);
      if (error) {
        emptyPinErrors[pin.pinNumber] = error;
        hasPinError = true;
      }
    }
  }

  const valid = !workoutNameError && !machineError && !generalError && !hasPinError;

  return {
    valid,
    workoutNameError,
    machineError,
    generalError,
    pinErrors: emptyPinErrors,
  };
}

export function computeWorkoutSummary(config: WorkoutConfig): WorkoutSummary {
  const exercises = config.exercises && config.exercises.length > 0 ? config.exercises : null;

  if (!exercises) {
    const orderedEnabledPins = [...config.pins]
      .filter((pin) => pin.enabled)
      .sort((a, b) => a.pinNumber - b.pinNumber);

    if (orderedEnabledPins.length === 0) {
      return {
        exerciseCount: 1,
        enabledPinCount: 0,
        totalReps: 0,
        totalVolumeKg: 0,
        minWeightKg: 0,
        maxWeightKg: 0,
        estimatedRestSeconds: 0,
        orderedEnabledPins: [],
      };
    }

    let totalReps = 0;
    let totalVolumeKg = 0;
    let minWeightKg = Infinity;
    let maxWeightKg = -Infinity;

    for (const pin of orderedEnabledPins) {
      const safeReps =
        Number.isFinite(pin.targetReps) && pin.targetReps > 0 ? pin.targetReps : 0;
      const safeWeight = Number.isFinite(pin.weightKg) && pin.weightKg > 0 ? pin.weightKg : 0;
      totalReps += safeReps;
      totalVolumeKg += safeReps * safeWeight;
      if (safeWeight < minWeightKg) minWeightKg = safeWeight;
      if (safeWeight > maxWeightKg) maxWeightKg = safeWeight;
    }

    return {
      exerciseCount: 1,
      enabledPinCount: orderedEnabledPins.length,
      totalReps,
      totalVolumeKg: Math.round(totalVolumeKg * 10) / 10,
      minWeightKg: minWeightKg === Infinity ? 0 : minWeightKg,
      maxWeightKg: maxWeightKg === -Infinity ? 0 : maxWeightKg,
      estimatedRestSeconds: Math.max(0, (orderedEnabledPins.length - 1) * 90),
      orderedEnabledPins,
    };
  }

  let enabledPinCount = 0;
  let totalReps = 0;
  let totalVolumeKg = 0;
  let minWeightKg = Infinity;
  let maxWeightKg = -Infinity;
  let estimatedRestSeconds = 0;
  const firstOrderedPins: SelectorPinConfig[] = [];

  exercises.forEach((ex, exIdx) => {
    const ordered = [...ex.pins]
      .filter((p) => p.enabled)
      .sort((a, b) => a.pinNumber - b.pinNumber);

    if (exIdx === 0) {
      firstOrderedPins.push(...ordered);
    }

    enabledPinCount += ordered.length;
    if (ordered.length > 0) {
      const rest = Number.isFinite(ex.restSeconds) ? Math.max(0, ex.restSeconds) : 90;
      estimatedRestSeconds += Math.max(0, ordered.length - 1) * rest;
      if (exIdx < exercises.length - 1) {
        estimatedRestSeconds += rest;
      }
    }

    for (const pin of ordered) {
      const safeReps =
        Number.isFinite(pin.targetReps) && pin.targetReps > 0 ? pin.targetReps : 0;
      const safeWeight = Number.isFinite(pin.weightKg) && pin.weightKg > 0 ? pin.weightKg : 0;
      totalReps += safeReps;
      totalVolumeKg += safeReps * safeWeight;
      if (safeWeight < minWeightKg) minWeightKg = safeWeight;
      if (safeWeight > maxWeightKg) maxWeightKg = safeWeight;
    }
  });

  return {
    exerciseCount: exercises.length,
    enabledPinCount,
    totalReps,
    totalVolumeKg: Math.round(totalVolumeKg * 10) / 10,
    minWeightKg: minWeightKg === Infinity ? 0 : minWeightKg,
    maxWeightKg: maxWeightKg === -Infinity ? 0 : maxWeightKg,
    estimatedRestSeconds,
    orderedEnabledPins: firstOrderedPins,
  };
}

export function buildDefaultPinsForMachine(machine: Machine): [
  SelectorPinConfig,
  SelectorPinConfig,
  SelectorPinConfig,
  SelectorPinConfig,
] {
  const cat = machine.resistanceCatalogueKg;
  const pick = (ratio: number): number => {
    const index = Math.min(cat.length - 1, Math.max(0, Math.floor((cat.length - 1) * ratio)));
    return cat[index];
  };

  if (machine.id === 'lat-pulldown') {
    return [
      { pinNumber: 1, enabled: true, weightKg: 20, targetReps: 5 },
      { pinNumber: 2, enabled: true, weightKg: 25, targetReps: 5 },
      { pinNumber: 3, enabled: true, weightKg: 30, targetReps: 8 },
      { pinNumber: 4, enabled: true, weightKg: 35, targetReps: 8 },
    ];
  }

  return [
    { pinNumber: 1, enabled: true, weightKg: pick(0.15), targetReps: 8 },
    { pinNumber: 2, enabled: true, weightKg: pick(0.3), targetReps: 8 },
    { pinNumber: 3, enabled: true, weightKg: pick(0.45), targetReps: 6 },
    { pinNumber: 4, enabled: false, weightKg: pick(0.6), targetReps: 6 },
  ];
}

export function buildWorkoutExerciseFromCatalogue(
  exercise: Exercise,
  idSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
): WorkoutExerciseConfig {
  const machine = getMachineById(exercise.machineId);
  const pins = machine
    ? buildDefaultPinsForMachine(machine)
    : ([
        { pinNumber: 1, enabled: true, weightKg: exercise.minWeightKg, targetReps: 10 },
        { pinNumber: 2, enabled: true, weightKg: exercise.minWeightKg, targetReps: 10 },
        { pinNumber: 3, enabled: true, weightKg: exercise.minWeightKg, targetReps: 8 },
        { pinNumber: 4, enabled: false, weightKg: exercise.minWeightKg, targetReps: 8 },
      ] as [SelectorPinConfig, SelectorPinConfig, SelectorPinConfig, SelectorPinConfig]);

  return {
    id: `exitem-${idSuffix}`,
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    machineId: exercise.machineId,
    machineName: exercise.machineName,
    targetMuscleGroup: exercise.category,
    restSeconds: exercise.recommended.restSeconds,
    pins,
  };
}
