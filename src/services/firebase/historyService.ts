import {
  DocumentSnapshot,
  QueryDocumentSnapshot,
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  where,
} from 'firebase/firestore';
import { getExerciseById } from '../../constants/exercises';
import { getMachineById, normalizeMuscleCategory } from '../../constants/machines';
import { PersonalRecordItem, WorkoutSessionRecord } from '../../types';
import {
  FirestorePersonalRecordDoc,
  FirestoreWorkoutHistoryDoc,
  OperationType,
} from '../../types/firebase';
import { db, handleFirestoreError } from './firebase';

export function mapHistoryDoc(docData: FirestoreWorkoutHistoryDoc): WorkoutSessionRecord {
  const completedIso =
    docData.completedAt && typeof docData.completedAt.toDate === 'function'
      ? docData.completedAt.toDate().toISOString()
      : new Date().toISOString();

  const completedSetsCount =
    typeof docData.completedSetsCount === 'number'
      ? docData.completedSetsCount
      : docData.pins.filter((p) => p.enabled).length;

  return {
    id: docData.historyId,
    sessionId: docData.sessionId,
    workoutId: docData.workoutId,
    sourceCardId: docData.sourceCardId ?? null,
    sourceCardVersion: docData.sourceCardVersion ?? null,
    sourceCardName: docData.sourceCardName ?? null,
    workoutName: docData.workoutName,
    machineId: docData.machineId,
    machineName: docData.machineName,
    category: normalizeMuscleCategory(docData.category),
    executionMode: docData.executionMode ?? 'manual',
    completedAt: completedIso,
    durationSeconds: docData.durationSeconds,
    completedSetsCount,
    skippedSetsCount: typeof docData.skippedSetsCount === 'number' ? docData.skippedSetsCount : 0,
    totalReps: docData.totalReps,
    totalVolumeKg: docData.totalVolumeKg,
    maxWeightKg: docData.maxWeightKg,
    pins: docData.pins.map((p) => ({
      pinNumber: p.pinNumber,
      enabled: p.enabled,
      weightKg: p.weight,
      targetReps: p.repetitions,
    })),
    exercises: docData.exercises?.map((ex) => ({
      ...ex,
      category: normalizeMuscleCategory(ex.category),
    })),
  };
}

export function mapPersonalRecordDoc(docData: FirestorePersonalRecordDoc): PersonalRecordItem {
  const exercise = docData.exerciseId ? getExerciseById(docData.exerciseId) : undefined;
  const machine = getMachineById(docData.machineId);
  const achievedIso =
    docData.achievedAt && typeof docData.achievedAt.toDate === 'function'
      ? docData.achievedAt.toDate().toISOString()
      : docData.updatedAt && typeof docData.updatedAt.toDate === 'function'
        ? docData.updatedAt.toDate().toISOString()
        : new Date().toISOString();

  return {
    recordId: docData.recordId,
    exerciseId: docData.exerciseId ?? docData.recordId,
    exerciseName: docData.exerciseName ?? exercise?.name ?? machine?.name ?? docData.machineId,
    machineId: docData.machineId,
    category: normalizeMuscleCategory(
      docData.category ?? exercise?.category ?? machine?.category
    ),
    maxWeightKg: docData.maxWeightKg,
    maxReps: docData.maxReps,
    maxVolumeKg: docData.maxVolumeKg ?? 0,
    maxSets: docData.maxSets ?? 0,
    achievedAt: achievedIso,
  };
}

export interface PaginatedHistoryResult {
  items: WorkoutSessionRecord[];
  lastCursor: QueryDocumentSnapshot | null;
  hasMore: boolean;
}

export async function fetchWorkoutHistoryPage(params: {
  uid: string;
  pageSize?: number;
  cursor?: DocumentSnapshot | null;
}): Promise<PaginatedHistoryResult> {
  const { uid, pageSize = 10, cursor = null } = params;
  const path = `users/${uid}/workoutHistory`;

  try {
    const colRef = collection(db, 'users', uid, 'workoutHistory');
    const q = cursor
      ? query(colRef, orderBy('completedAt', 'desc'), startAfter(cursor), limit(pageSize + 1))
      : query(colRef, orderBy('completedAt', 'desc'), limit(pageSize + 1));

    const snap = await getDocs(q);
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    const items = pageDocs.map((d) => mapHistoryDoc(d.data() as FirestoreWorkoutHistoryDoc));
    const lastCursor = pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null;

    return { items, lastCursor, hasMore };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeWorkoutHistory(
  uid: string,
  onData: (records: WorkoutSessionRecord[]) => void,
  onError: (err: Error) => void,
  maxItems = 100
): () => void {
  const path = `users/${uid}/workoutHistory`;
  const q = query(
    collection(db, 'users', uid, 'workoutHistory'),
    orderBy('completedAt', 'desc'),
    limit(maxItems)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) =>
        mapHistoryDoc(d.data() as FirestoreWorkoutHistoryDoc)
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

export function subscribePersonalRecords(
  uid: string,
  onData: (records: PersonalRecordItem[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/personalRecords`;
  const q = query(collection(db, 'users', uid, 'personalRecords'), where('uid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapPersonalRecordDoc(d.data() as FirestorePersonalRecordDoc))
        .sort((a, b) => b.maxWeightKg - a.maxWeightKg);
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
