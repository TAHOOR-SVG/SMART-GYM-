import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getMachineById, normalizeMuscleCategory } from '../../constants/machines';
import { Machine, SelectorPinConfig, WorkoutConfig } from '../../types';
import {
  FirestorePinItem,
  FirestoreWorkoutDoc,
  OperationType,
} from '../../types/firebase';
import {
  normalizeWorkoutExercises,
  validateWorkoutConfiguration,
} from '../../utils/workoutValidation';
import { db, handleFirestoreError } from './firebase';
import {
  fromFirestorePins,
  mapFirestoreWorkoutToApp,
  toFirestorePins,
  toFirestoreWorkoutExercises,
} from './workoutMappers';

export { fromFirestorePins, mapFirestoreWorkoutToApp, toFirestorePins };
export type { FirestorePinItem, Machine };

export function generateWorkoutId(): string {
  return `w-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function buildWorkoutPayloadFields(config: WorkoutConfig) {
  const exercises = normalizeWorkoutExercises(config);
  const primaryExercise = exercises[0];
  const primaryMachine =
    getMachineById(primaryExercise?.machineId ?? config.machineId);

  if (!primaryMachine) {
    throw new Error('Select a valid machine from the SmartGym catalogue.');
  }

  const primaryPins = primaryExercise ? primaryExercise.pins : config.pins;

  return {
    workoutName: config.workoutName.trim().slice(0, 60),
    category:
      config.category ??
      (exercises.length > 1
        ? 'Full Body'
        : normalizeMuscleCategory(primaryExercise?.targetMuscleGroup ?? primaryMachine.category)),
    isDraft: Boolean(config.isDraft),
    machineId: primaryMachine.id,
    machineName: primaryMachine.name,
    exerciseName: (primaryExercise?.exerciseName || primaryMachine.name).slice(0, 80),
    targetMuscleGroup: normalizeMuscleCategory(
      primaryExercise?.targetMuscleGroup ?? primaryMachine.category
    ),
    pins: toFirestorePins(primaryPins, primaryMachine),
    exercises: toFirestoreWorkoutExercises(exercises),
  };
}

export async function saveNewWorkout(uid: string, config: WorkoutConfig): Promise<string> {
  if (!config.isDraft) {
    const machine = getMachineById(config.machineId);
    const validation = validateWorkoutConfiguration(config, machine);
    if (!validation.valid) {
      throw new Error(
        validation.workoutNameError ||
          validation.machineError ||
          validation.generalError ||
          'Workout configuration failed validation.'
      );
    }
  } else if (config.workoutName.trim().length < 2) {
    throw new Error('Draft workout name must be at least 2 characters.');
  }

  const workoutId =
    /^[a-zA-Z0-9_\-]+$/.test(config.id) && config.id.length <= 128
      ? config.id
      : generateWorkoutId();
  const path = `users/${uid}/workouts/${workoutId}`;
  const fields = buildWorkoutPayloadFields(config);

  const payload = {
    workoutId,
    uid,
    ...fields,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'workouts', workoutId), payload);
    return workoutId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExistingWorkout(uid: string, config: WorkoutConfig): Promise<void> {
  if (!config.isDraft) {
    const machine = getMachineById(config.machineId);
    const validation = validateWorkoutConfiguration(config, machine);
    if (!validation.valid) {
      throw new Error(
        validation.workoutNameError ||
          validation.machineError ||
          validation.generalError ||
          'Workout configuration failed validation.'
      );
    }
  } else if (config.workoutName.trim().length < 2) {
    throw new Error('Draft workout name must be at least 2 characters.');
  }

  const path = `users/${uid}/workouts/${config.id}`;
  const fields = buildWorkoutPayloadFields(config);

  try {
    await updateDoc(doc(db, 'users', uid, 'workouts', config.id), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function duplicateSavedWorkout(
  uid: string,
  source: WorkoutConfig
): Promise<WorkoutConfig> {
  const baseName = source.workoutName.replace(/\s*\(Copy\)$/i, '').trim();
  const copyName = `${baseName} (Copy)`.slice(0, 60);
  const newId = generateWorkoutId();

  const cloned: WorkoutConfig = {
    ...source,
    id: newId,
    workoutName: copyName,
    createdAt: new Date().toISOString(),
  };

  await saveNewWorkout(uid, cloned);
  return cloned;
}

export async function deleteSavedWorkout(uid: string, workoutId: string): Promise<void> {
  const path = `users/${uid}/workouts/${workoutId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workouts', workoutId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserWorkouts(
  uid: string,
  onData: (workouts: WorkoutConfig[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/workouts`;
  const q = query(collection(db, 'users', uid, 'workouts'), where('uid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapFirestoreWorkoutToApp(d.data() as FirestoreWorkoutDoc))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export type { SelectorPinConfig };
