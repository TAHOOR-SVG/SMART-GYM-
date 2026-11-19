import { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { extractFriendlyFirestoreMessage } from '../services/firebase/firebase';
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_FITNESS_PREFS,
  FitnessPreferenceFlags,
  saveUserPreferences,
  subscribeUserPreferences,
} from '../services/firebase/settingsService';
import { AppSettings } from '../types';

export function applyThemeToDom(theme: AppSettings['theme']) {
  const root = document.documentElement;
  if (theme === 'light') {
    root.setAttribute('data-theme', 'light');
    root.classList.remove('dark');
  } else if (theme === 'charcoal') {
    root.setAttribute('data-theme', 'charcoal');
    root.classList.add('dark');
  } else {
    root.removeAttribute('data-theme');
    root.classList.add('dark');
  }
}

export function useUserSettings(user: User | null, profileReady: boolean) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [fitnessPreferences, setFitnessPreferences] = useState<FitnessPreferenceFlags>(
    DEFAULT_FITNESS_PREFS
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    applyThemeToDom(settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    if (!user || !profileReady) {
      setSettings(DEFAULT_APP_SETTINGS);
      setFitnessPreferences(DEFAULT_FITNESS_PREFS);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    const unsubscribe = subscribeUserPreferences(
      user.uid,
      (docData) => {
        if (docData) {
          setSettings({
            theme: docData.theme ?? 'obsidian',
            unit: docData.unit ?? 'kg',
            notifications: docData.notifications ?? DEFAULT_APP_SETTINGS.notifications,
            privacy: docData.privacy ?? DEFAULT_APP_SETTINGS.privacy,
            device: docData.device ?? DEFAULT_APP_SETTINGS.device,
          });
          setFitnessPreferences(docData.fitnessPreferences ?? DEFAULT_FITNESS_PREFS);
        }
        setLoading(false);
      },
      (err) => {
        setError(extractFriendlyFirestoreMessage(err));
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user, profileReady]);

  const persistPreferences = useCallback(
    async (nextSettings: AppSettings, nextFitnessPrefs: FitnessPreferenceFlags) => {
      if (!user) return;
      setSaving(true);
      setError(null);
      try {
        await saveUserPreferences({
          uid: user.uid,
          settings: nextSettings,
          fitnessPreferences: nextFitnessPrefs,
        });
      } catch (err) {
        const msg = extractFriendlyFirestoreMessage(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setSaving(false);
      }
    },
    [user]
  );

  return {
    settings,
    fitnessPreferences,
    loading,
    saving,
    error,
    setSettings,
    setFitnessPreferences,
    persistPreferences,
  };
}
