import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { extractFriendlyFirestoreMessage } from '../services/firebase/firebase';
import {
  activateWorkoutPlan,
  deleteWorkoutPlan,
  saveNewWorkoutPlan,
  subscribeUserWorkoutPlans,
  updateWorkoutPlan,
} from '../services/firebase/planService';
import { PlanSplitType, PlannedWorkoutItem, WorkoutPlan } from '../types';

export function useWorkoutPlans(user: User | null, profileReady: boolean) {
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !profileReady) {
      setPlans([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    const unsubscribe = subscribeUserWorkoutPlans(
      user.uid,
      (items) => {
        setPlans(items);
        setLoading(false);
      },
      (err) => {
        setError(extractFriendlyFirestoreMessage(err));
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user, profileReady]);

  const activePlan = useMemo(
    () => plans.find((p) => p.isActive) ?? null,
    [plans]
  );

  const createPlan = useCallback(
    async (params: {
      planName: string;
      splitType: PlanSplitType;
      description: string;
      isActive: boolean;
      days: PlannedWorkoutItem[];
    }): Promise<WorkoutPlan> => {
      if (!user) throw new Error('Authentication required to create a workout plan.');
      if (mutating) throw new Error('A plan operation is already in progress.');
      setMutating(true);
      setError(null);
      try {
        return await saveNewWorkoutPlan(user.uid, params, plans);
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user, mutating, plans]
  );

  const savePlanUpdates = useCallback(
    async (plan: WorkoutPlan): Promise<void> => {
      if (!user) throw new Error('Authentication required to update workout plans.');
      if (mutating) throw new Error('A plan operation is already in progress.');
      setMutating(true);
      setError(null);
      try {
        await updateWorkoutPlan(user.uid, plan, plans);
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user, mutating, plans]
  );

  const setPlanActive = useCallback(
    async (planId: string): Promise<void> => {
      if (!user) throw new Error('Authentication required to activate a workout plan.');
      if (mutating) throw new Error('A plan operation is already in progress.');
      setMutating(true);
      setError(null);
      try {
        await activateWorkoutPlan(user.uid, planId, plans);
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user, mutating, plans]
  );

  const removePlan = useCallback(
    async (planId: string): Promise<void> => {
      if (!user) throw new Error('Authentication required to delete a workout plan.');
      if (mutating) throw new Error('A plan operation is already in progress.');
      setMutating(true);
      setError(null);
      try {
        await deleteWorkoutPlan(user.uid, planId);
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
    plans,
    activePlan,
    loading,
    mutating,
    error,
    createPlan,
    savePlanUpdates,
    setPlanActive,
    removePlan,
  };
}
