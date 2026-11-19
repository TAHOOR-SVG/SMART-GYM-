import { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { extractFriendlyFirestoreMessage } from '../services/firebase/firebase';
import { subscribeUserProfile, updateUserProfile } from '../services/firebase/userService';
import { FitnessGoals, WeightUnit } from '../types';
import { FirestoreUserProfileDoc } from '../types/firebase';

export function useUserProfile(user: User | null, profileReady: boolean) {
  const [profileDoc, setProfileDoc] = useState<FirestoreUserProfileDoc | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !profileReady) {
      setProfileDoc(null);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    const unsubscribe = subscribeUserProfile(
      user.uid,
      (docData) => {
        setProfileDoc(docData);
        setLoading(false);
      },
      (err) => {
        setError(extractFriendlyFirestoreMessage(err));
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user, profileReady]);

  const saveProfile = useCallback(
    async (params: {
      fullName: string;
      fitnessGoal: FitnessGoals['primaryGoal'];
      weeklyTargetSessions: number;
      preferredSplit: string;
      preferredUnit: WeightUnit;
    }) => {
      if (!user) {
        throw new Error('You must be signed in to update your profile.');
      }
      if (saving) return;
      setSaving(true);
      setError(null);
      try {
        await updateUserProfile({
          uid: user.uid,
          authUser: user,
          ...params,
        });
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setSaving(false);
      }
    },
    [user, saving]
  );

  return {
    profileDoc,
    loading,
    saving,
    error,
    saveProfile,
  };
}
