import { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { extractFriendlyFirestoreMessage } from '../services/firebase/firebase';
import {
  createWorkoutCardFromConfigInDb,
  createWorkoutCardInDb,
  deleteWorkoutCardInDb,
  duplicateWorkoutCardInDb,
  setWorkoutCardStatusInDb,
  subscribeUserWorkoutCards,
  toggleWorkoutCardFavoriteInDb,
  updateWorkoutCardInDb,
} from '../services/firebase/workoutCardService';
import { WorkoutCard, WorkoutCardStatus, WorkoutConfig } from '../types';

export function useWorkoutCards(user: User | null, profileReady: boolean) {
  const [workoutCards, setWorkoutCards] = useState<WorkoutCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !profileReady) {
      setWorkoutCards([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    const unsubscribe = subscribeUserWorkoutCards(
      user.uid,
      (cards) => {
        setWorkoutCards(cards);
        setLoading(false);
      },
      (err) => {
        setError(extractFriendlyFirestoreMessage(err));
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user, profileReady]);

  const createCard = useCallback(
    async (card: WorkoutCard): Promise<WorkoutCard> => {
      if (!user) throw new Error('Authentication required to create a workout card.');
      setMutating(true);
      setError(null);
      try {
        return await createWorkoutCardInDb(user.uid, card);
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user]
  );

  const createCardFromWorkout = useCallback(
    async (
      config: WorkoutConfig,
      options?: { description?: string; status?: WorkoutCardStatus; isFavorite?: boolean }
    ): Promise<WorkoutCard> => {
      if (!user) throw new Error('Authentication required to save a workout card.');
      setMutating(true);
      setError(null);
      try {
        return await createWorkoutCardFromConfigInDb(user.uid, config, options);
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user]
  );

  const updateCard = useCallback(
    async (card: WorkoutCard, options?: { incrementVersion?: boolean }): Promise<WorkoutCard> => {
      if (!user) throw new Error('Authentication required to update a workout card.');
      setMutating(true);
      setError(null);
      try {
        return await updateWorkoutCardInDb(user.uid, card, options);
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user]
  );

  const duplicateCard = useCallback(
    async (source: WorkoutCard): Promise<WorkoutCard> => {
      if (!user) throw new Error('Authentication required to duplicate a workout card.');
      setMutating(true);
      setError(null);
      try {
        return await duplicateWorkoutCardInDb(user.uid, source);
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user]
  );

  const archiveCard = useCallback(
    async (cardId: string): Promise<void> => {
      if (!user) throw new Error('Authentication required.');
      setMutating(true);
      setError(null);
      try {
        await setWorkoutCardStatusInDb(user.uid, cardId, 'archived');
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user]
  );

  const restoreCard = useCallback(
    async (cardId: string, status: 'active' | 'draft' = 'active'): Promise<void> => {
      if (!user) throw new Error('Authentication required.');
      setMutating(true);
      setError(null);
      try {
        await setWorkoutCardStatusInDb(user.uid, cardId, status);
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user]
  );

  const toggleFavoriteCard = useCallback(
    async (cardId: string, nextFavorite: boolean): Promise<void> => {
      if (!user) throw new Error('Authentication required.');
      setMutating(true);
      setError(null);
      try {
        await toggleWorkoutCardFavoriteInDb(user.uid, cardId, nextFavorite);
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user]
  );

  const deleteCard = useCallback(
    async (cardId: string): Promise<void> => {
      if (!user) throw new Error('Authentication required.');
      setMutating(true);
      setError(null);
      try {
        await deleteWorkoutCardInDb(user.uid, cardId);
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setMutating(false);
      }
    },
    [user]
  );

  return {
    workoutCards,
    loading,
    mutating,
    error,
    createCard,
    createCardFromWorkout,
    updateCard,
    duplicateCard,
    archiveCard,
    restoreCard,
    toggleFavoriteCard,
    deleteCard,
  };
}
