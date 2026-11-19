import { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { extractFriendlyFirestoreMessage } from '../services/firebase/firebase';
import {
  deleteSavedWorkout,
  duplicateSavedWorkout,
  generateWorkoutId,
  saveNewWorkout,
  subscribeUserWorkouts,
  updateExistingWorkout,
} from '../services/firebase/workoutService';
import { WorkoutConfig } from '../types';

export function useWorkouts(user: User | null, profileReady: boolean) {
  const [savedWorkouts, setSavedWorkouts] = useState<WorkoutConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !profileReady) {
      setSavedWorkouts([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    const unsubscribe = subscribeUserWorkouts(
      user.uid,
      (items) => {
        setSavedWorkouts(items);
        setLoading(false);
      },
      (err) => {
        setError(extractFriendlyFirestoreMessage(err));
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user, profileReady]);

  const createWorkout = useCallback(
    async (config: WorkoutConfig): Promise<WorkoutConfig> => {
      if (!user) throw new Error('Authentication required to save workouts.');
      if (mutating) throw new Error('A workout operation is already in progress.');
      setMutating(true);
      setError(null);
      try {
        const newId = generateWorkoutId();
        const nextConfig: WorkoutConfig = {
          ...config,
          id: newId,
          workoutName: config.workoutName.trim(),
          createdAt: new Date().toISOString(),
        };
        await saveNewWorkout(user.uid, nextConfig);
        return nextConfig;
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user, mutating]
  );

  const updateWorkout = useCallback(
    async (config: WorkoutConfig): Promise<WorkoutConfig> => {
      if (!user) throw new Error('Authentication required to update workouts.');
      if (mutating) throw new Error('A workout operation is already in progress.');
      setMutating(true);
      setError(null);
      try {
        const updated: WorkoutConfig = {
          ...config,
          workoutName: config.workoutName.trim(),
          createdAt: new Date().toISOString(),
        };
        await updateExistingWorkout(user.uid, updated);
        return updated;
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user, mutating]
  );

  const duplicateWorkout = useCallback(
    async (source: WorkoutConfig): Promise<WorkoutConfig> => {
      if (!user) throw new Error('Authentication required to duplicate workouts.');
      if (mutating) throw new Error('A workout operation is already in progress.');
      setMutating(true);
      setError(null);
      try {
        return await duplicateSavedWorkout(user.uid, source);
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user, mutating]
  );

  const deleteWorkout = useCallback(
    async (workoutId: string): Promise<void> => {
      if (!user) throw new Error('Authentication required to delete workouts.');
      if (mutating) throw new Error('A workout operation is already in progress.');
      setMutating(true);
      setError(null);
      try {
        await deleteSavedWorkout(user.uid, workoutId);
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user, mutating]
  );

  return {
    savedWorkouts,
    loading,
    mutating,
    error,
    createWorkout,
    updateWorkout,
    duplicateWorkout,
    deleteWorkout,
  };
}
