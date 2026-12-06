import { getExerciseById } from '../../constants/exercises';
import { getMachineById, normalizeMuscleCategory } from '../../constants/machines';
import { Machine, WorkoutConfig, WorkoutExerciseConfig } from '../../types';
import {
  FirestorePinItem,
  FirestoreWorkoutDoc,
  FirestoreWorkoutExerciseItem,
} from '../../types/firebase';

export function toFirestorePins(
  pins: WorkoutConfig['pins'],
  machine: Machine
): [FirestorePinItem, FirestorePinItem, FirestorePinItem, FirestorePinItem] {
  const fallbackWeight = machine.resistanceCatalogueKg[0] ?? 10;
  return pins.map((pin) => ({
    pinNumber: pin.pinNumber,
    enabled: Boolean(pin.enabled),
    weight:
      Number.isFinite(pin.weightKg) && pin.weightKg > 0 && pin.weightKg <= 500
        ? pin.weightKg
        : fallbackWeight,
    repetitions:
      Number.isInteger(pin.targetReps) && pin.targetReps >= 1 && pin.targetReps <= 50
        ? pin.targetReps
        : 5,
  })) as [FirestorePinItem, FirestorePinItem, FirestorePinItem, FirestorePinItem];
}

export function fromFirestorePins(
  pins: FirestoreWorkoutDoc['pins']
): WorkoutConfig['pins'] {
  return pins.map((pin) => ({
    pinNumber: pin.pinNumber,
    enabled: pin.enabled,
    weightKg: pin.weight,
    targetReps: pin.repetitions,
  })) as WorkoutConfig['pins'];
}

export function toFirestoreWorkoutExercises(
  exercises: WorkoutExerciseConfig[]
): FirestoreWorkoutExerciseItem[] {
  return exercises.map((item) => {
    const machine = getMachineById(item.machineId);
    const exercise = getExerciseById(item.exerciseId);
    const safeMachine: Machine = machine ?? {
      id: item.machineId,
      name: item.machineName,
      category: item.targetMuscleGroup,
      targetMuscles: [],
      secondaryMuscles: [],
      shortDescription: '',
      fullDescription: '',
      instructions: [],
      imageUrl: '',
      resistanceCatalogueKg: [10],
      minWeightKg: 10,
      maxWeightKg: 100,
      incrementKg: 5,
      controllerModel: 'ESP32-C3 Quad-Pin Actuator',
      pinCount: 4,
    };

    return {
      id: item.id,
      exerciseId: item.exerciseId,
      exerciseName: (item.exerciseName || exercise?.name || safeMachine.name).slice(0, 80),
      machineId: safeMachine.id,
      machineName: safeMachine.name.slice(0, 80),
      targetMuscleGroup: normalizeMuscleCategory(
        item.targetMuscleGroup || exercise?.category || safeMachine.category
      ),
      restSeconds:
        Number.isInteger(item.restSeconds) && item.restSeconds >= 0 && item.restSeconds <= 600
          ? item.restSeconds
          : 90,
      ...(item.notes && item.notes.trim()
        ? { notes: item.notes.trim().slice(0, 240) }
        : {}),
      pins: toFirestorePins(item.pins, safeMachine),
    };
  });
}

export function fromFirestoreWorkoutExercises(
  docData: FirestoreWorkoutDoc
): WorkoutExerciseConfig[] {
  if (docData.exercises && docData.exercises.length > 0) {
    return docData.exercises.map((item) => ({
      id: item.id,
      exerciseId: item.exerciseId,
      exerciseName: item.exerciseName,
      machineId: item.machineId,
      machineName: item.machineName,
      targetMuscleGroup: normalizeMuscleCategory(item.targetMuscleGroup),
      restSeconds: item.restSeconds ?? 90,
      ...(item.notes ? { notes: item.notes } : {}),
      pins: fromFirestorePins(item.pins),
    }));
  }

  return [
    {
      id: `item-${docData.workoutId}`,
      exerciseId: docData.machineId,
      exerciseName: docData.exerciseName || docData.machineName,
      machineId: docData.machineId,
      machineName: docData.machineName,
      targetMuscleGroup: normalizeMuscleCategory(docData.targetMuscleGroup),
      restSeconds: 90,
      pins: fromFirestorePins(docData.pins),
    },
  ];
}

export function mapFirestoreWorkoutToApp(docData: FirestoreWorkoutDoc): WorkoutConfig {
  const updatedIso =
    docData.updatedAt && typeof docData.updatedAt.toDate === 'function'
      ? docData.updatedAt.toDate().toISOString()
      : new Date().toISOString();

  const exercises = fromFirestoreWorkoutExercises(docData);
  const primary = exercises[0];
  const pins = primary ? primary.pins : fromFirestorePins(docData.pins);

  return {
    id: docData.workoutId,
    workoutName: docData.workoutName,
    category:
      docData.category ??
      normalizeMuscleCategory(docData.targetMuscleGroup),
    isDraft: Boolean(docData.isDraft),
    machineId: primary?.machineId ?? docData.machineId,
    exercises,
    pins,
    createdAt: updatedIso,
  };
}
