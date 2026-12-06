import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getMachineById, normalizeMuscleCategory } from '../../constants/machines';
import { WorkoutCard, WorkoutCardStatus, WorkoutConfig } from '../../types';
import { FirestoreWorkoutCardDoc, OperationType } from '../../types/firebase';
import {
  MAX_CARD_DESCRIPTION_LENGTH,
  estimateCardDurationMinutes,
  validateWorkoutCard,
  workoutConfigToCardDraft,
} from '../../utils/workoutCards';
import { db, handleFirestoreError } from './firebase';
import {
  fromFirestorePins,
  toFirestoreWorkoutExercises,
} from './workoutMappers';

export function generateWorkoutCardId(): string {
  return `card-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function mapFirestoreWorkoutCardToApp(
  docData: FirestoreWorkoutCardDoc
): WorkoutCard {
  const createdIso =
    docData.createdAt && typeof docData.createdAt.toDate === 'function'
      ? docData.createdAt.toDate().toISOString()
      : new Date().toISOString();
  const updatedIso =
    docData.updatedAt && typeof docData.updatedAt.toDate === 'function'
      ? docData.updatedAt.toDate().toISOString()
      : createdIso;

  const exercises = (docData.exercises ?? []).map((item) => ({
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

  return {
    id: docData.cardId,
    uid: docData.uid,
    name: docData.name,
    description: docData.description ?? '',
    category: docData.category ?? exercises[0]?.targetMuscleGroup ?? 'Full Body',
    exercises,
    estimatedDurationMinutes:
      typeof docData.estimatedDurationMinutes === 'number' &&
      docData.estimatedDurationMinutes > 0
        ? docData.estimatedDurationMinutes
        : estimateCardDurationMinutes(exercises),
    status: docData.status ?? 'active',
    isFavorite: Boolean(docData.isFavorite),
    version: typeof docData.version === 'number' && docData.version >= 1 ? docData.version : 1,
    lastPerformedAt: docData.lastPerformedAt ?? null,
    createdAt: createdIso,
    updatedAt: updatedIso,
  };
}

function buildWorkoutCardWriteFields(card: WorkoutCard, nextVersion?: number) {
  if (!card.exercises || card.exercises.length === 0) {
    throw new Error('Add at least one exercise to save a workout card.');
  }
  const primaryMachine = getMachineById(card.exercises[0].machineId);
  if (!primaryMachine) {
    throw new Error('Select a valid machine for the first exercise.');
  }

  const exercisesPayload = toFirestoreWorkoutExercises(card.exercises);
  const estimatedDurationMinutes = Math.max(
    1,
    Math.min(
      300,
      Math.round(
        card.estimatedDurationMinutes > 0
          ? card.estimatedDurationMinutes
          : estimateCardDurationMinutes(card.exercises)
      )
    )
  );

  return {
    name: card.name.trim().slice(0, 60),
    description: (card.description ?? '').trim().slice(0, MAX_CARD_DESCRIPTION_LENGTH),
    category: card.category,
    exercises: exercisesPayload,
    estimatedDurationMinutes,
    status: card.status,
    isFavorite: Boolean(card.isFavorite),
    version: Math.max(1, Math.floor(nextVersion ?? card.version ?? 1)),
    lastPerformedAt: card.lastPerformedAt ?? null,
  };
}

export async function createWorkoutCardInDb(
  uid: string,
  card: WorkoutCard
): Promise<WorkoutCard> {
  const validation = validateWorkoutCard(card);
  if (!validation.valid) {
    throw new Error(
      validation.workoutNameError ||
        validation.descriptionError ||
        validation.generalError ||
        'Workout card failed validation.'
    );
  }

  const cardId =
    /^[a-zA-Z0-9_\-]+$/.test(card.id) && card.id.length <= 128
      ? card.id
      : generateWorkoutCardId();
  const path = `users/${uid}/workoutCards/${cardId}`;
  const fields = buildWorkoutCardWriteFields(card, 1);

  try {
    await setDoc(doc(db, 'users', uid, 'workoutCards', cardId), {
      cardId,
      uid,
      ...fields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const nowIso = new Date().toISOString();
    return {
      ...card,
      id: cardId,
      uid,
      name: fields.name,
      description: fields.description,
      category: fields.category,
      exercises: fields.exercises.map((item) => ({
        id: item.id,
        exerciseId: item.exerciseId,
        exerciseName: item.exerciseName,
        machineId: item.machineId,
        machineName: item.machineName,
        targetMuscleGroup: normalizeMuscleCategory(item.targetMuscleGroup),
        restSeconds: item.restSeconds,
        ...(item.notes ? { notes: item.notes } : {}),
        pins: fromFirestorePins(item.pins),
      })),
      estimatedDurationMinutes: fields.estimatedDurationMinutes,
      status: fields.status,
      isFavorite: fields.isFavorite,
      version: fields.version,
      lastPerformedAt: fields.lastPerformedAt,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createWorkoutCardFromConfigInDb(
  uid: string,
  config: WorkoutConfig,
  options?: { description?: string; status?: WorkoutCardStatus; isFavorite?: boolean }
): Promise<WorkoutCard> {
  const draft = workoutConfigToCardDraft(config, options);
  return createWorkoutCardInDb(uid, draft);
}

export async function updateWorkoutCardInDb(
  uid: string,
  card: WorkoutCard,
  options?: { incrementVersion?: boolean }
): Promise<WorkoutCard> {
  const validation = validateWorkoutCard(card);
  if (!validation.valid) {
    throw new Error(
      validation.workoutNameError ||
        validation.descriptionError ||
        validation.generalError ||
        'Workout card failed validation.'
    );
  }

  const nextVersion =
    options?.incrementVersion === false
      ? Math.max(1, Math.floor(card.version || 1))
      : Math.max(1, Math.floor(card.version || 1)) + 1;

  const path = `users/${uid}/workoutCards/${card.id}`;
  const fields = buildWorkoutCardWriteFields(card, nextVersion);

  try {
    await updateDoc(doc(db, 'users', uid, 'workoutCards', card.id), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
    return {
      ...card,
      uid,
      name: fields.name,
      description: fields.description,
      category: fields.category,
      exercises: fields.exercises.map((item) => ({
        id: item.id,
        exerciseId: item.exerciseId,
        exerciseName: item.exerciseName,
        machineId: item.machineId,
        machineName: item.machineName,
        targetMuscleGroup: normalizeMuscleCategory(item.targetMuscleGroup),
        restSeconds: item.restSeconds,
        ...(item.notes ? { notes: item.notes } : {}),
        pins: fromFirestorePins(item.pins),
      })),
      estimatedDurationMinutes: fields.estimatedDurationMinutes,
      status: fields.status,
      isFavorite: fields.isFavorite,
      version: fields.version,
      lastPerformedAt: fields.lastPerformedAt,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function duplicateWorkoutCardInDb(
  uid: string,
  source: WorkoutCard
): Promise<WorkoutCard> {
  const baseName = source.name.replace(/\s*\(Copy\)$/i, '').trim();
  const copyName = `${baseName} (Copy)`.slice(0, 60);
  const newId = generateWorkoutCardId();
  const nowIso = new Date().toISOString();

  const cloned: WorkoutCard = {
    ...source,
    id: newId,
    uid,
    name: copyName,
    status: source.status === 'archived' ? 'active' : source.status,
    isFavorite: false,
    version: 1,
    lastPerformedAt: null,
    exercises: source.exercises.map((ex, idx) => ({
      ...ex,
      id: `${ex.id.slice(0, 20)}-cp-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      pins: ex.pins.map((p) => ({ ...p })) as WorkoutCard['exercises'][number]['pins'],
    })),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return createWorkoutCardInDb(uid, cloned);
}

export async function setWorkoutCardStatusInDb(
  uid: string,
  cardId: string,
  status: WorkoutCardStatus
): Promise<void> {
  const path = `users/${uid}/workoutCards/${cardId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'workoutCards', cardId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleWorkoutCardFavoriteInDb(
  uid: string,
  cardId: string,
  isFavorite: boolean
): Promise<void> {
  const path = `users/${uid}/workoutCards/${cardId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'workoutCards', cardId), {
      isFavorite,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWorkoutCardInDb(
  uid: string,
  cardId: string
): Promise<void> {
  const path = `users/${uid}/workoutCards/${cardId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workoutCards', cardId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserWorkoutCards(
  uid: string,
  onData: (cards: WorkoutCard[]) => void,
  onError: (err: Error) => void,
  maxItems = 100
): () => void {
  const path = `users/${uid}/workoutCards`;
  const q = query(
    collection(db, 'users', uid, 'workoutCards'),
    where('uid', '==', uid),
    limit(maxItems)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapFirestoreWorkoutCardToApp(d.data() as FirestoreWorkoutCardDoc))
        .sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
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
