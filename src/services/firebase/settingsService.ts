import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { AppSettings } from '../../types';
import { FirestoreUserPreferencesDoc, OperationType } from '../../types/firebase';
import { db, handleFirestoreError } from './firebase';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'obsidian',
  unit: 'kg',
  notifications: {
    workoutReminders: true,
    restTimerCue: true,
    pinChangeAlert: true,
  },
  privacy: {
    analyticsOptIn: true,
    shareProgressWithCoach: false,
  },
  device: {
    autoReconnectBle: true,
    scanTimeoutSeconds: 15,
  },
};

export interface FitnessPreferenceFlags {
  warmUpReminder: boolean;
  autoProgressionOptIn: boolean;
}

export const DEFAULT_FITNESS_PREFS: FitnessPreferenceFlags = {
  warmUpReminder: true,
  autoProgressionOptIn: false,
};

function getPreferencesPath(uid: string): string {
  return `users/${uid}/settings/preferences`;
}

export async function saveUserPreferences(params: {
  uid: string;
  settings: AppSettings;
  fitnessPreferences: FitnessPreferenceFlags;
}): Promise<void> {
  const path = getPreferencesPath(params.uid);
  const scanTimeout = Math.min(
    60,
    Math.max(5, Math.round(params.settings.device.scanTimeoutSeconds))
  );

  const payload = {
    uid: params.uid,
    unit: params.settings.unit,
    theme: params.settings.theme,
    notifications: {
      workoutReminders: Boolean(params.settings.notifications.workoutReminders),
      restTimerCue: Boolean(params.settings.notifications.restTimerCue),
      pinChangeAlert: Boolean(params.settings.notifications.pinChangeAlert),
    },
    privacy: {
      analyticsOptIn: Boolean(params.settings.privacy.analyticsOptIn),
      shareProgressWithCoach: Boolean(params.settings.privacy.shareProgressWithCoach),
    },
    device: {
      autoReconnectBle: Boolean(params.settings.device.autoReconnectBle),
      scanTimeoutSeconds: scanTimeout,
    },
    fitnessPreferences: {
      warmUpReminder: Boolean(params.fitnessPreferences.warmUpReminder),
      autoProgressionOptIn: Boolean(params.fitnessPreferences.autoProgressionOptIn),
    },
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', params.uid, 'settings', 'preferences'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ensureUserPreferences(uid: string): Promise<FirestoreUserPreferencesDoc> {
  const path = getPreferencesPath(uid);
  try {
    const ref = doc(db, 'users', uid, 'settings', 'preferences');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as FirestoreUserPreferencesDoc;
    }
    await saveUserPreferences({
      uid,
      settings: DEFAULT_APP_SETTINGS,
      fitnessPreferences: DEFAULT_FITNESS_PREFS,
    });
    const created = await getDoc(ref);
    if (!created.exists()) {
      throw new Error('Failed to create default user preferences.');
    }
    return created.data() as FirestoreUserPreferencesDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeUserPreferences(
  uid: string,
  onData: (prefs: FirestoreUserPreferencesDoc | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = getPreferencesPath(uid);
  return onSnapshot(
    doc(db, 'users', uid, 'settings', 'preferences'),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as FirestoreUserPreferencesDoc) : null);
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
