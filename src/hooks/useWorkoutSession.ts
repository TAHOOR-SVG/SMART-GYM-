import { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { extractFriendlyFirestoreMessage } from '../services/firebase/firebase';
import {
  cancelSessionInDb,
  completeWorkoutSessionAtomically,
  createWorkoutSessionInDb,
  persistSessionProgressInDb,
  subscribeActiveWorkoutSession,
} from '../services/firebase/sessionService';
import {
  ExecutionMode,
  SessionCompletionSummary,
  WorkoutCard,
  WorkoutConfig,
  WorkoutSession,
  WorkoutSessionRecord,
} from '../types';
import {
  cancelWorkoutSession,
  createInitialWorkoutSession,
  pauseWorkoutSession,
  recordSetInSession,
  resumeWorkoutSession,
  skipExerciseInSession,
  skipSetInSession,
} from '../utils/sessionEngine';
import {
  computeSessionCompletionSummary,
  findPreviousCardSession,
} from '../utils/workoutCards';

export function useWorkoutSession(user: User | null, profileReady: boolean) {
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const completingRef = useRef(false);

  useEffect(() => {
    if (!user || !profileReady) {
      setActiveSession(null);
      setLoading(false);
      setError(null);
      completingRef.current = false;
      return;
    }

    setLoading(true);
    setError(null);
    const unsubscribe = subscribeActiveWorkoutSession(
      user.uid,
      (session) => {
        setActiveSession(session);
        setLoading(false);
      },
      (err) => {
        setError(extractFriendlyFirestoreMessage(err));
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user, profileReady]);

  const startSession = useCallback(
    async (params: {
      workout?: WorkoutConfig;
      card?: WorkoutCard;
      executionMode?: ExecutionMode;
      planId?: string | null;
      planDayId?: string | null;
    }): Promise<WorkoutSession> => {
      if (!user) throw new Error('Authentication required to start a workout session.');
      if (mutating) throw new Error('A session operation is already in progress.');
      setMutating(true);
      setError(null);
      try {
        const initial = createInitialWorkoutSession({
          workout: params.workout,
          card: params.card,
          executionMode: params.executionMode ?? 'manual',
          planId: params.planId ?? null,
          planDayId: params.planDayId ?? null,
        });
        const created = await createWorkoutSessionInDb(user.uid, initial);
        setActiveSession(created);
        return created;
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

  const logSet = useCallback(
    async (params: {
      exerciseIndex: number;
      setIndex: number;
      actualWeightKg: number;
      actualReps: number;
      elapsedActiveSeconds: number;
    }): Promise<WorkoutSession> => {
      if (!user || !activeSession) {
        throw new Error('No active workout session.');
      }
      if (mutating) throw new Error('Session update is already in progress.');
      setMutating(true);
      setError(null);
      try {
        const updated = {
          ...recordSetInSession({
            session: activeSession,
            exerciseIndex: params.exerciseIndex,
            setIndex: params.setIndex,
            actualWeightKg: params.actualWeightKg,
            actualReps: params.actualReps,
          }),
          accumulatedActiveSeconds: Math.max(0, Math.floor(params.elapsedActiveSeconds)),
        };
        await persistSessionProgressInDb(user.uid, updated);
        setActiveSession(updated);
        return updated;
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user, activeSession, mutating]
  );

  const skipSet = useCallback(
    async (params: {
      exerciseIndex: number;
      setIndex: number;
      elapsedActiveSeconds: number;
    }): Promise<WorkoutSession> => {
      if (!user || !activeSession) {
        throw new Error('No active workout session.');
      }
      if (mutating) throw new Error('Session update is already in progress.');
      setMutating(true);
      setError(null);
      try {
        const updated = {
          ...skipSetInSession({
            session: activeSession,
            exerciseIndex: params.exerciseIndex,
            setIndex: params.setIndex,
          }),
          accumulatedActiveSeconds: Math.max(0, Math.floor(params.elapsedActiveSeconds)),
        };
        await persistSessionProgressInDb(user.uid, updated);
        setActiveSession(updated);
        return updated;
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user, activeSession, mutating]
  );

  const skipExercise = useCallback(
    async (params: {
      exerciseIndex: number;
      elapsedActiveSeconds: number;
    }): Promise<WorkoutSession> => {
      if (!user || !activeSession) {
        throw new Error('No active workout session.');
      }
      if (mutating) throw new Error('Session update is already in progress.');
      setMutating(true);
      setError(null);
      try {
        const updated = {
          ...skipExerciseInSession({
            session: activeSession,
            exerciseIndex: params.exerciseIndex,
          }),
          accumulatedActiveSeconds: Math.max(0, Math.floor(params.elapsedActiveSeconds)),
        };
        await persistSessionProgressInDb(user.uid, updated);
        setActiveSession(updated);
        return updated;
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user, activeSession, mutating]
  );

  const pauseSession = useCallback(
    async (elapsedActiveSeconds: number): Promise<void> => {
      if (!user || !activeSession) return;
      setMutating(true);
      setError(null);
      try {
        const paused = pauseWorkoutSession(activeSession, elapsedActiveSeconds);
        await persistSessionProgressInDb(user.uid, paused);
        setActiveSession(paused);
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user, activeSession]
  );

  const resumeSession = useCallback(async (): Promise<void> => {
    if (!user || !activeSession) return;
    setMutating(true);
    setError(null);
    try {
      const resumed = resumeWorkoutSession(activeSession);
      await persistSessionProgressInDb(user.uid, resumed);
      setActiveSession(resumed);
    } catch (err) {
      const msg = extractFriendlyFirestoreMessage(err);
      setError(msg);
      throw new Error(msg);
    } finally {
      setMutating(false);
    }
  }, [user, activeSession]);

  const cancelSession = useCallback(
    async (elapsedActiveSeconds: number): Promise<void> => {
      if (!user || !activeSession) return;
      setMutating(true);
      setError(null);
      try {
        const cancelled = cancelWorkoutSession(activeSession, elapsedActiveSeconds);
        await cancelSessionInDb(user.uid, cancelled);
        setActiveSession(null);
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user, activeSession]
  );

  const completeSession = useCallback(
    async (
      elapsedActiveSeconds: number,
      priorHistory: WorkoutSessionRecord[] = []
    ): Promise<SessionCompletionSummary> => {
      if (!user || !activeSession) {
        throw new Error('No active workout session to complete.');
      }
      if (completingRef.current) {
        throw new Error('Workout completion is already being processed.');
      }
      completingRef.current = true;
      setMutating(true);
      setError(null);
      try {
        const result = await completeWorkoutSessionAtomically({
          uid: user.uid,
          session: activeSession,
          elapsedActiveSeconds,
        });
        const previousCardSession = findPreviousCardSession(
          priorHistory,
          result.completedSession.sourceCardId,
          result.completedSession.id
        );
        const summary = computeSessionCompletionSummary({
          completedSession: result.completedSession,
          historyId: result.historyId,
          exerciseSummaries: result.exerciseSummaries,
          previousCardSession,
          newPersonalRecordsCount: result.newPersonalRecordsCount,
          improvedPrExerciseIds: result.improvedPrExerciseIds,
        });
        setActiveSession(null);
        return summary;
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        completingRef.current = false;
        setMutating(false);
      }
    },
    [user, activeSession]
  );

  return {
    activeSession,
    loading,
    mutating,
    error,
    startSession,
    logSet,
    skipSet,
    skipExercise,
    pauseSession,
    resumeSession,
    cancelSession,
    completeSession,
  };
}
