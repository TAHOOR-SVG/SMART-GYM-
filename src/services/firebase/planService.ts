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
  writeBatch,
} from 'firebase/firestore';
import { PlanSplitType, PlannedWorkoutItem, WorkoutPlan } from '../../types';
import { FirestoreWorkoutPlanDoc, OperationType } from '../../types/firebase';
import { db, handleFirestoreError } from './firebase';

export function generatePlanId(): string {
  return `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function mapFirestorePlanToApp(docData: FirestoreWorkoutPlanDoc): WorkoutPlan {
  const createdIso =
    docData.createdAt && typeof docData.createdAt.toDate === 'function'
      ? docData.createdAt.toDate().toISOString()
      : new Date().toISOString();
  const updatedIso =
    docData.updatedAt && typeof docData.updatedAt.toDate === 'function'
      ? docData.updatedAt.toDate().toISOString()
      : createdIso;

  return {
    id: docData.planId,
    planName: docData.planName,
    splitType: docData.splitType,
    description: docData.description ?? '',
    isActive: Boolean(docData.isActive),
    days: Array.isArray(docData.days) ? docData.days : [],
    createdAt: createdIso,
    updatedAt: updatedIso,
  };
}

export async function saveNewWorkoutPlan(
  uid: string,
  params: {
    planName: string;
    splitType: PlanSplitType;
    description: string;
    isActive: boolean;
    days: PlannedWorkoutItem[];
  },
  existingPlans: WorkoutPlan[]
): Promise<WorkoutPlan> {
  const trimmedName = params.planName.trim().slice(0, 80);
  if (trimmedName.length < 2) {
    throw new Error('Plan name must be at least 2 characters.');
  }

  const planId = generatePlanId();
  const path = `users/${uid}/workoutPlans/${planId}`;
  const cleanDays = params.days.slice(0, 14).map((d) => ({
    dayId: d.dayId,
    dayLabel: d.dayLabel.trim().slice(0, 40) || d.dayOfWeek,
    dayOfWeek: d.dayOfWeek,
    workoutId: d.workoutId,
    workoutName: d.workoutName.slice(0, 60),
    completedSessionId: d.completedSessionId ?? null,
    lastCompletedAt: d.lastCompletedAt ?? null,
  }));

  try {
    if (params.isActive && existingPlans.some((p) => p.isActive)) {
      const batch = writeBatch(db);
      for (const other of existingPlans) {
        if (other.isActive) {
          batch.update(doc(db, 'users', uid, 'workoutPlans', other.id), {
            isActive: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
      batch.set(doc(db, 'users', uid, 'workoutPlans', planId), {
        planId,
        uid,
        planName: trimmedName,
        splitType: params.splitType,
        description: params.description.trim().slice(0, 300),
        isActive: true,
        days: cleanDays,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await setDoc(doc(db, 'users', uid, 'workoutPlans', planId), {
        planId,
        uid,
        planName: trimmedName,
        splitType: params.splitType,
        description: params.description.trim().slice(0, 300),
        isActive: params.isActive,
        days: cleanDays,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const nowIso = new Date().toISOString();
    return {
      id: planId,
      planName: trimmedName,
      splitType: params.splitType,
      description: params.description.trim().slice(0, 300),
      isActive: params.isActive,
      days: cleanDays,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWorkoutPlan(
  uid: string,
  plan: WorkoutPlan,
  existingPlans: WorkoutPlan[]
): Promise<void> {
  const trimmedName = plan.planName.trim().slice(0, 80);
  if (trimmedName.length < 2) {
    throw new Error('Plan name must be at least 2 characters.');
  }

  const path = `users/${uid}/workoutPlans/${plan.id}`;
  const cleanDays = plan.days.slice(0, 14).map((d) => ({
    dayId: d.dayId,
    dayLabel: d.dayLabel.trim().slice(0, 40) || d.dayOfWeek,
    dayOfWeek: d.dayOfWeek,
    workoutId: d.workoutId,
    workoutName: d.workoutName.slice(0, 60),
    completedSessionId: d.completedSessionId ?? null,
    lastCompletedAt: d.lastCompletedAt ?? null,
  }));

  try {
    if (plan.isActive && existingPlans.some((p) => p.isActive && p.id !== plan.id)) {
      const batch = writeBatch(db);
      for (const other of existingPlans) {
        if (other.isActive && other.id !== plan.id) {
          batch.update(doc(db, 'users', uid, 'workoutPlans', other.id), {
            isActive: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
      batch.update(doc(db, 'users', uid, 'workoutPlans', plan.id), {
        planName: trimmedName,
        splitType: plan.splitType,
        description: plan.description.trim().slice(0, 300),
        isActive: true,
        days: cleanDays,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(doc(db, 'users', uid, 'workoutPlans', plan.id), {
        planName: trimmedName,
        splitType: plan.splitType,
        description: plan.description.trim().slice(0, 300),
        isActive: plan.isActive,
        days: cleanDays,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function activateWorkoutPlan(
  uid: string,
  targetPlanId: string,
  existingPlans: WorkoutPlan[]
): Promise<void> {
  const path = `users/${uid}/workoutPlans/${targetPlanId}`;
  try {
    const batch = writeBatch(db);
    for (const p of existingPlans) {
      const nextActive = p.id === targetPlanId;
      if (p.isActive !== nextActive) {
        batch.update(doc(db, 'users', uid, 'workoutPlans', p.id), {
          isActive: nextActive,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWorkoutPlan(uid: string, planId: string): Promise<void> {
  const path = `users/${uid}/workoutPlans/${planId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workoutPlans', planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserWorkoutPlans(
  uid: string,
  onData: (plans: WorkoutPlan[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/workoutPlans`;
  const q = query(collection(db, 'users', uid, 'workoutPlans'), where('uid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapFirestorePlanToApp(d.data() as FirestoreWorkoutPlanDoc))
        .sort((a, b) => {
          if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        });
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
