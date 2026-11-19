import { User, updateProfile } from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { FirestoreUserProfileDoc, OperationType } from '../../types/firebase';
import { FitnessGoals, WeightUnit } from '../../types';
import { db, handleFirestoreError } from './firebase';

export function getUserDocPath(uid: string): string {
  return `users/${uid}`;
}

export async function getUserProfile(uid: string): Promise<FirestoreUserProfileDoc | null> {
  const path = getUserDocPath(uid);
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as FirestoreUserProfileDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserProfile(params: {
  uid: string;
  fullName: string;
  email: string;
  photoURL?: string | null;
  fitnessGoal?: FitnessGoals['primaryGoal'];
  weeklyTargetSessions?: number;
  preferredSplit?: string;
  preferredUnit?: WeightUnit;
}): Promise<void> {
  const path = getUserDocPath(params.uid);
  const safeName = params.fullName.trim().slice(0, 80) || 'SmartGym Athlete';
  const safeEmail = params.email.trim().slice(0, 160);
  const payload = {
    uid: params.uid,
    fullName: safeName.length >= 2 ? safeName : 'SmartGym Athlete',
    email: safeEmail,
    photoURL: params.photoURL ?? null,
    fitnessGoal: params.fitnessGoal ?? 'Strength',
    weeklyTargetSessions: params.weeklyTargetSessions ?? 4,
    preferredSplit: params.preferredSplit ?? 'Upper / Lower',
    preferredUnit: params.preferredUnit ?? 'kg',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', params.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function ensureUserProfile(user: User, fallbackName?: string): Promise<FirestoreUserProfileDoc> {
  const existing = await getUserProfile(user.uid);
  if (existing) {
    return existing;
  }

  const resolvedName =
    fallbackName?.trim() ||
    user.displayName?.trim() ||
    user.email?.split('@')[0] ||
    'SmartGym Athlete';

  await createUserProfile({
    uid: user.uid,
    fullName: resolvedName,
    email: user.email ?? `${user.uid}@smartgym.local`,
    photoURL: user.photoURL ?? null,
  });

  const created = await getUserProfile(user.uid);
  if (!created) {
    throw new Error('Unable to verify created user profile in Firestore.');
  }
  return created;
}

export async function updateUserProfile(params: {
  uid: string;
  authUser?: User | null;
  fullName: string;
  fitnessGoal: FitnessGoals['primaryGoal'];
  weeklyTargetSessions: number;
  preferredSplit: string;
  preferredUnit: WeightUnit;
}): Promise<void> {
  const path = getUserDocPath(params.uid);
  const safeName = params.fullName.trim().slice(0, 80);
  if (safeName.length < 2) {
    throw new Error('Full name must be at least 2 characters.');
  }

  try {
    await updateDoc(doc(db, 'users', params.uid), {
      fullName: safeName,
      fitnessGoal: params.fitnessGoal,
      weeklyTargetSessions: Math.min(7, Math.max(1, Math.round(params.weeklyTargetSessions))),
      preferredSplit: params.preferredSplit.trim().slice(0, 60) || 'Upper / Lower',
      preferredUnit: params.preferredUnit,
      updatedAt: serverTimestamp(),
    });
    if (params.authUser && params.authUser.displayName !== safeName) {
      await updateProfile(params.authUser, { displayName: safeName });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: FirestoreUserProfileDoc | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = getUserDocPath(uid);
  return onSnapshot(
    doc(db, 'users', uid),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as FirestoreUserProfileDoc) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
