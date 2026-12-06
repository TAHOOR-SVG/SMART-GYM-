import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  fetchCoachHealth,
  sendCoachChatMessage,
} from '../services/coachService';
import {
  clearCoachMessagesInDb,
  saveCoachMessageToDb,
  subscribeCoachMessages,
} from '../services/firebase/coachHistoryService';
import { extractFriendlyFirestoreMessage } from '../services/firebase/firebase';
import {
  subscribePersonalRecords,
  subscribeWorkoutHistory,
} from '../services/firebase/historyService';
import { DEFAULT_FITNESS_PREFS } from '../services/firebase/settingsService';
import {
  fetchPairedDevices,
  subscribeHardwareDevicesStream,
} from '../services/hardwareService';
import {
  AppSettings,
  CoachHealthStatus,
  CoachMessage,
  ExecutionMode,
  FitnessGoals,
  HardwareDeviceSnapshot,
  HardwareStatus,
  PersonalRecordItem,
  PlanSplitType,
  PlannedWorkoutItem,
  SessionCompletionSummary,
  ToastNotice,
  UserPreviewProfile,
  WorkoutCard,
  WorkoutCardStatus,
  WorkoutConfig,
  WorkoutPlan,
  WorkoutSession,
  WorkoutSessionRecord,
} from '../types';
import { useAuth } from './useAuth';
import { useUserProfile } from './useUserProfile';
import { useUserSettings } from './useUserSettings';
import { useWorkoutCards } from './useWorkoutCards';
import { useWorkoutPlans } from './useWorkoutPlans';
import { useWorkoutSession } from './useWorkoutSession';
import { useWorkouts } from './useWorkouts';

interface AppContextValue {
  settings: AppSettings;
  settingsLoading: boolean;
  settingsSaving: boolean;
  settingsError: string | null;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  updateNotificationSettings: (partial: Partial<AppSettings['notifications']>) => Promise<void>;
  updatePrivacySettings: (partial: Partial<AppSettings['privacy']>) => Promise<void>;
  updateDeviceSettings: (partial: Partial<AppSettings['device']>) => Promise<void>;
  profile: UserPreviewProfile;
  profileLoading: boolean;
  profileSaving: boolean;
  profileError: string | null;
  saveUserProfileAndGoals: (params: {
    displayName: string;
    goals: FitnessGoals;
  }) => Promise<void>;
  hardwareStatus: HardwareStatus;
  hardwareDevices: HardwareDeviceSnapshot[];
  hardwareLoading: boolean;
  hardwareError: string | null;
  refreshHardwareDevices: () => Promise<void>;
  setHardwareDevicesState: (devices: HardwareDeviceSnapshot[]) => void;
  activeWorkoutConfig: WorkoutConfig | null;
  savedConfigs: WorkoutConfig[];
  workoutsLoading: boolean;
  workoutsMutating: boolean;
  workoutsError: string | null;
  createSavedWorkout: (config: WorkoutConfig) => Promise<WorkoutConfig>;
  updateSavedWorkout: (config: WorkoutConfig) => Promise<WorkoutConfig>;
  duplicateSavedWorkoutByConfig: (source: WorkoutConfig) => Promise<WorkoutConfig>;
  deleteSavedWorkoutById: (workoutId: string) => Promise<void>;
  setActiveWorkoutConfig: (config: WorkoutConfig | null) => void;
  workoutCards: WorkoutCard[];
  cardsLoading: boolean;
  cardsMutating: boolean;
  cardsError: string | null;
  createWorkoutCard: (card: WorkoutCard) => Promise<WorkoutCard>;
  createCardFromWorkout: (
    config: WorkoutConfig,
    options?: { description?: string; status?: WorkoutCardStatus; isFavorite?: boolean }
  ) => Promise<WorkoutCard>;
  updateWorkoutCard: (
    card: WorkoutCard,
    options?: { incrementVersion?: boolean }
  ) => Promise<WorkoutCard>;
  duplicateWorkoutCard: (source: WorkoutCard) => Promise<WorkoutCard>;
  archiveWorkoutCard: (cardId: string) => Promise<void>;
  restoreWorkoutCard: (cardId: string, status?: 'active' | 'draft') => Promise<void>;
  toggleFavoriteWorkoutCard: (cardId: string, nextFavorite: boolean) => Promise<void>;
  deleteWorkoutCard: (cardId: string) => Promise<void>;
  workoutPlans: WorkoutPlan[];
  activeWorkoutPlan: WorkoutPlan | null;
  plansLoading: boolean;
  plansMutating: boolean;
  plansError: string | null;
  createWorkoutPlan: (params: {
    planName: string;
    splitType: PlanSplitType;
    description: string;
    isActive: boolean;
    days: PlannedWorkoutItem[];
  }) => Promise<WorkoutPlan>;
  updateWorkoutPlanById: (plan: WorkoutPlan) => Promise<void>;
  activateWorkoutPlanById: (planId: string) => Promise<void>;
  deleteWorkoutPlanById: (planId: string) => Promise<void>;
  activeSession: WorkoutSession | null;
  lastCompletionSummary: SessionCompletionSummary | null;
  clearLastCompletionSummary: () => void;
  sessionLoading: boolean;
  sessionMutating: boolean;
  sessionError: string | null;
  startWorkoutSession: (params: {
    workout?: WorkoutConfig;
    card?: WorkoutCard;
    executionMode?: ExecutionMode;
    planId?: string | null;
    planDayId?: string | null;
  }) => Promise<WorkoutSession>;
  logWorkoutSet: (params: {
    exerciseIndex: number;
    setIndex: number;
    actualWeightKg: number;
    actualReps: number;
    elapsedActiveSeconds: number;
  }) => Promise<WorkoutSession>;
  skipWorkoutSet: (params: {
    exerciseIndex: number;
    setIndex: number;
    elapsedActiveSeconds: number;
  }) => Promise<WorkoutSession>;
  skipWorkoutExercise: (params: {
    exerciseIndex: number;
    elapsedActiveSeconds: number;
  }) => Promise<WorkoutSession>;
  pauseActiveSession: (elapsedActiveSeconds: number) => Promise<void>;
  resumeActiveSession: () => Promise<void>;
  cancelActiveSession: (elapsedActiveSeconds: number) => Promise<void>;
  completeActiveSession: (elapsedActiveSeconds: number) => Promise<SessionCompletionSummary>;
  workoutHistory: WorkoutSessionRecord[];
  historyLoading: boolean;
  historyError: string | null;
  personalRecords: PersonalRecordItem[];
  recordsLoading: boolean;
  recordsError: string | null;
  coachMessages: CoachMessage[];
  coachHealth: CoachHealthStatus | null;
  coachSending: boolean;
  coachError: string | null;
  sendCoachPrompt: (promptText: string) => Promise<void>;
  retryCoachPrompt: (promptText: string) => Promise<void>;
  clearCoachMessages: () => Promise<void>;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toasts: ToastNotice[];
  pushToast: (notice: Omit<ToastNotice, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const DEFAULT_HARDWARE_STATUS: HardwareStatus = {
  connectionState: 'disconnected',
  deviceName: null,
  firmwareVersion: null,
  lastConfirmedOperation: null,
  eStopEngaged: false,
  machineStateLabel: 'No ESP32-C3 paired',
  pairedDevicesCount: 0,
  onlineDevicesCount: 0,
};

function deriveHardwareStatus(devices: HardwareDeviceSnapshot[]): HardwareStatus {
  if (devices.length === 0) {
    return DEFAULT_HARDWARE_STATUS;
  }

  const onlineList = devices.filter((d) => d.status === 'ONLINE');
  const safetyLocked = devices.find((d) => d.status === 'SAFETY_LOCKED' || d.eStopEngaged);
  const errorDev = devices.find((d) => d.status === 'ERROR');
  const connectingDev = devices.find((d) => d.status === 'CONNECTING');
  const primary = onlineList[0] ?? safetyLocked ?? errorDev ?? connectingDev ?? devices[0];

  let connectionState: HardwareStatus['connectionState'] = 'disconnected';
  let machineStateLabel = 'ESP32-C3 Offline';

  if (safetyLocked) {
    connectionState = 'safety_locked';
    machineStateLabel = safetyLocked.safetyLockReason || 'Safety Lock / E-Stop Engaged';
  } else if (onlineList.length > 0) {
    connectionState = 'connected';
    machineStateLabel = onlineList[0].actuatorVerified
      ? 'Online · Actuator Verified'
      : 'Online · Telemetry Only (Actuator Unverified)';
  } else if (connectingDev) {
    connectionState = 'connecting';
    machineStateLabel = 'Connecting to ESP32-C3...';
  } else if (errorDev) {
    connectionState = 'error';
    machineStateLabel = 'Controller Fault Detected';
  } else {
    connectionState = 'disconnected';
    machineStateLabel = `${devices.length} Paired · Offline`;
  }

  return {
    connectionState,
    deviceName: primary.deviceName,
    firmwareVersion: primary.firmwareVersion,
    lastConfirmedOperation: primary.lastConfirmedOperation,
    eStopEngaged: Boolean(safetyLocked),
    machineStateLabel,
    pairedDevicesCount: devices.length,
    onlineDevicesCount: onlineList.length,
  };
}

const AppStateContext = createContext<AppContextValue | undefined>(undefined);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const { user, profileReady } = useAuth();
  const {
    profileDoc,
    loading: profileLoading,
    saving: profileSaving,
    error: profileError,
    saveProfile,
  } = useUserProfile(user, profileReady);
  const {
    savedWorkouts,
    loading: workoutsLoading,
    mutating: workoutsMutating,
    error: workoutsError,
    createWorkout,
    updateWorkout,
    duplicateWorkout,
    deleteWorkout,
  } = useWorkouts(user, profileReady);
  const {
    workoutCards,
    loading: cardsLoading,
    mutating: cardsMutating,
    error: cardsError,
    createCard,
    createCardFromWorkout,
    updateCard,
    duplicateCard,
    archiveCard,
    restoreCard,
    toggleFavoriteCard,
    deleteCard,
  } = useWorkoutCards(user, profileReady);
  const {
    plans: workoutPlans,
    activePlan: activeWorkoutPlan,
    loading: plansLoading,
    mutating: plansMutating,
    error: plansError,
    createPlan,
    savePlanUpdates,
    setPlanActive,
    removePlan,
  } = useWorkoutPlans(user, profileReady);
  const {
    activeSession,
    loading: sessionLoading,
    mutating: sessionMutating,
    error: sessionError,
    startSession,
    logSet,
    skipSet,
    skipExercise,
    pauseSession,
    resumeSession,
    cancelSession,
    completeSession,
  } = useWorkoutSession(user, profileReady);
  const {
    settings,
    fitnessPreferences,
    loading: settingsLoading,
    saving: settingsSaving,
    error: settingsError,
    setSettings,
    setFitnessPreferences,
    persistPreferences,
  } = useUserSettings(user, profileReady);

  const [hardwareDevices, setHardwareDevices] = useState<HardwareDeviceSnapshot[]>([]);
  const [hardwareLoading, setHardwareLoading] = useState(false);
  const [hardwareError, setHardwareError] = useState<string | null>(null);
  const [activeWorkoutConfig, setActiveWorkoutConfig] = useState<WorkoutConfig | null>(null);
  const [lastCompletionSummary, setLastCompletionSummary] =
    useState<SessionCompletionSummary | null>(null);
  const [workoutHistory, setWorkoutHistory] = useState<WorkoutSessionRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [personalRecords, setPersonalRecords] = useState<PersonalRecordItem[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [coachMessages, setCoachMessages] = useState<CoachMessage[]>([]);
  const [coachHealth, setCoachHealth] = useState<CoachHealthStatus | null>(null);
  const [coachSending, setCoachSending] = useState(false);
  const [coachError, setCoachError] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const hardwareStatus = useMemo(
    () => deriveHardwareStatus(hardwareDevices),
    [hardwareDevices]
  );

  // Reset active state on logout / user switch
  useEffect(() => {
    if (!user) {
      setActiveWorkoutConfig(null);
      setLastCompletionSummary(null);
      setWorkoutHistory([]);
      setHistoryError(null);
      setPersonalRecords([]);
      setRecordsError(null);
      setCoachMessages([]);
      setCoachError(null);
      setHardwareDevices([]);
      setHardwareError(null);
    }
  }, [user]);

  // Load AI Coach backend health status
  useEffect(() => {
    let active = true;
    fetchCoachHealth()
      .then((health) => {
        if (active) setCoachHealth(health);
      })
      .catch(() => {
        if (active) {
          setCoachHealth({
            configured: false,
            model: 'gemini-4-hydrogen',
            status: 'unconfigured',
            message: 'Unable to reach AI Coach backend health endpoint.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshHardwareDevices = useCallback(async () => {
    if (!user) return;
    setHardwareLoading(true);
    setHardwareError(null);
    try {
      const devices = await fetchPairedDevices();
      setHardwareDevices(devices);
    } catch (err) {
      setHardwareError(err instanceof Error ? err.message : 'Unable to load paired devices.');
    } finally {
      setHardwareLoading(false);
    }
  }, [user]);

  // Subscribe to real-time ESP32-C3 hardware SSE stream when authenticated
  useEffect(() => {
    if (!user || !profileReady) {
      setHardwareDevices([]);
      setHardwareLoading(false);
      return;
    }

    void refreshHardwareDevices();
    const unsub = subscribeHardwareDevicesStream({
      onDevices: (devices) => {
        setHardwareDevices(devices);
        setHardwareError(null);
      },
      onError: (err) => {
        setHardwareError(err.message);
      },
    });
    return () => unsub();
  }, [user, profileReady, refreshHardwareDevices]);

  // Keep activeWorkoutConfig synced with Firestore savedWorkouts when available
  useEffect(() => {
    if (!user || !profileReady) return;
    if (savedWorkouts.length === 0) {
      setActiveWorkoutConfig(null);
      return;
    }
    setActiveWorkoutConfig((current) => {
      if (!current) return savedWorkouts.find((w) => !w.isDraft) ?? savedWorkouts[0];
      const match = savedWorkouts.find((w) => w.id === current.id);
      return match ?? current;
    });
  }, [user, profileReady, savedWorkouts]);

  // Subscribe to Firestore workoutHistory, personalRecords, and coachMessages
  useEffect(() => {
    if (!user || !profileReady) {
      setWorkoutHistory([]);
      setHistoryLoading(false);
      setHistoryError(null);
      setPersonalRecords([]);
      setRecordsLoading(false);
      setRecordsError(null);
      setCoachMessages([]);
      return;
    }

    setHistoryLoading(true);
    setHistoryError(null);
    const unsubHistory = subscribeWorkoutHistory(
      user.uid,
      (records) => {
        setWorkoutHistory(records);
        setHistoryLoading(false);
      },
      (err) => {
        setHistoryError(extractFriendlyFirestoreMessage(err));
        setHistoryLoading(false);
      }
    );

    setRecordsLoading(true);
    setRecordsError(null);
    const unsubRecords = subscribePersonalRecords(
      user.uid,
      (records) => {
        setPersonalRecords(records);
        setRecordsLoading(false);
      },
      (err) => {
        setRecordsError(extractFriendlyFirestoreMessage(err));
        setRecordsLoading(false);
      }
    );

    const unsubCoach = subscribeCoachMessages(
      user.uid,
      (messages) => {
        setCoachMessages(messages);
      },
      (err) => {
        setCoachError(extractFriendlyFirestoreMessage(err));
      }
    );

    return () => {
      unsubHistory();
      unsubRecords();
      unsubCoach();
    };
  }, [user, profileReady]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (notice: Omit<ToastNotice, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...notice, id }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 4500);
    },
    [dismissToast]
  );

  const profile = useMemo<UserPreviewProfile>(() => {
    return {
      uid: user?.uid,
      displayName:
        profileDoc?.fullName ||
        user?.displayName ||
        user?.email?.split('@')[0] ||
        'Athlete',
      email: profileDoc?.email ?? user?.email ?? null,
      photoURL: profileDoc?.photoURL ?? user?.photoURL ?? null,
      emailVerified: user?.emailVerified ?? false,
      authStatus: user ? 'authenticated' : 'unauthenticated_preview',
      goals: {
        primaryGoal: profileDoc?.fitnessGoal ?? 'Strength',
        weeklyTargetSessions: profileDoc?.weeklyTargetSessions ?? 4,
        preferredSplit: profileDoc?.preferredSplit ?? 'Upper / Lower',
        warmUpReminder:
          fitnessPreferences.warmUpReminder ?? DEFAULT_FITNESS_PREFS.warmUpReminder,
        autoProgressionOptIn:
          fitnessPreferences.autoProgressionOptIn ??
          DEFAULT_FITNESS_PREFS.autoProgressionOptIn,
      },
    };
  }, [user, profileDoc, fitnessPreferences]);

  const applyAndPersistSettings = useCallback(
    async (nextSettings: AppSettings, nextFitnessPrefs = fitnessPreferences) => {
      const previousSettings = settings;
      setSettings(nextSettings);
      try {
        await persistPreferences(nextSettings, nextFitnessPrefs);
      } catch (err) {
        setSettings(previousSettings);
        const message = err instanceof Error ? err.message : 'Unable to save settings.';
        pushToast({
          title: 'Failed to save settings',
          description: message,
          variant: 'error',
        });
        throw err;
      }
    },
    [settings, fitnessPreferences, setSettings, persistPreferences, pushToast]
  );

  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      const next = { ...settings, ...partial };
      await applyAndPersistSettings(next);
      if (partial.unit && user) {
        await saveProfile({
          fullName: profile.displayName,
          fitnessGoal: profile.goals.primaryGoal,
          weeklyTargetSessions: profile.goals.weeklyTargetSessions,
          preferredSplit: profile.goals.preferredSplit,
          preferredUnit: partial.unit,
        });
      }
    },
    [settings, applyAndPersistSettings, user, saveProfile, profile]
  );

  const updateNotificationSettings = useCallback(
    async (partial: Partial<AppSettings['notifications']>) => {
      await applyAndPersistSettings({
        ...settings,
        notifications: { ...settings.notifications, ...partial },
      });
    },
    [settings, applyAndPersistSettings]
  );

  const updatePrivacySettings = useCallback(
    async (partial: Partial<AppSettings['privacy']>) => {
      await applyAndPersistSettings({
        ...settings,
        privacy: { ...settings.privacy, ...partial },
      });
    },
    [settings, applyAndPersistSettings]
  );

  const updateDeviceSettings = useCallback(
    async (partial: Partial<AppSettings['device']>) => {
      await applyAndPersistSettings({
        ...settings,
        device: { ...settings.device, ...partial },
      });
    },
    [settings, applyAndPersistSettings]
  );

  const saveUserProfileAndGoals = useCallback(
    async (params: { displayName: string; goals: FitnessGoals }) => {
      await saveProfile({
        fullName: params.displayName,
        fitnessGoal: params.goals.primaryGoal,
        weeklyTargetSessions: params.goals.weeklyTargetSessions,
        preferredSplit: params.goals.preferredSplit,
        preferredUnit: settings.unit,
      });
      const nextFitnessPrefs = {
        warmUpReminder: params.goals.warmUpReminder,
        autoProgressionOptIn: params.goals.autoProgressionOptIn,
      };
      setFitnessPreferences(nextFitnessPrefs);
      await persistPreferences(settings, nextFitnessPrefs);
    },
    [saveProfile, settings, setFitnessPreferences, persistPreferences]
  );

  const createSavedWorkout = useCallback(
    async (config: WorkoutConfig): Promise<WorkoutConfig> => {
      const saved = await createWorkout(config);
      setActiveWorkoutConfig(saved);
      return saved;
    },
    [createWorkout]
  );

  const updateSavedWorkout = useCallback(
    async (config: WorkoutConfig): Promise<WorkoutConfig> => {
      const updated = await updateWorkout(config);
      setActiveWorkoutConfig(updated);
      return updated;
    },
    [updateWorkout]
  );

  const duplicateSavedWorkoutByConfig = useCallback(
    async (source: WorkoutConfig): Promise<WorkoutConfig> => {
      const copy = await duplicateWorkout(source);
      setActiveWorkoutConfig(copy);
      return copy;
    },
    [duplicateWorkout]
  );

  const deleteSavedWorkoutById = useCallback(
    async (workoutId: string): Promise<void> => {
      await deleteWorkout(workoutId);
      setActiveWorkoutConfig((prev) => (prev?.id === workoutId ? null : prev));
    },
    [deleteWorkout]
  );

  const clearLastCompletionSummary = useCallback(() => {
    setLastCompletionSummary(null);
  }, []);

  const startWorkoutSession = useCallback(
    async (params: {
      workout?: WorkoutConfig;
      card?: WorkoutCard;
      executionMode?: ExecutionMode;
      planId?: string | null;
      planDayId?: string | null;
    }): Promise<WorkoutSession> => {
      setLastCompletionSummary(null);
      return startSession(params);
    },
    [startSession]
  );

  const completeActiveSession = useCallback(
    async (elapsedActiveSeconds: number): Promise<SessionCompletionSummary> => {
      const summary = await completeSession(elapsedActiveSeconds, workoutHistory);
      setLastCompletionSummary(summary);
      return summary;
    },
    [completeSession, workoutHistory]
  );

  const executeCoachTurn = useCallback(
    async (promptText: string, skipSavingUserTurn: boolean) => {
      const trimmed = promptText.trim();
      if (!trimmed || !user || coachSending) return;

      setCoachSending(true);
      setCoachError(null);

      try {
        if (!skipSavingUserTurn) {
          await saveCoachMessageToDb({
            uid: user.uid,
            sender: 'user',
            content: trimmed,
          });
        }

        const result = await sendCoachChatMessage({
          message: trimmed,
          history: coachMessages,
        });

        const safeReply = typeof result?.reply === 'string' ? result.reply.trim() : '';
        if (!safeReply) {
          throw new Error('Gemini AI Coach returned an empty response. Please retry.');
        }

        await saveCoachMessageToDb({
          uid: user.uid,
          sender: 'assistant',
          content: safeReply,
          model: result.model,
        });
      } catch (err) {
        const msg =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Unable to reach Gemini AI Coach.';
        setCoachError(msg);
        await saveCoachMessageToDb({
          uid: user.uid,
          sender: 'system_notice',
          content: `AI Coach unavailable: ${msg}`,
        }).catch(() => undefined);
      } finally {
        setCoachSending(false);
      }
    },
    [user, coachSending, coachMessages]
  );

  const sendCoachPrompt = useCallback(
    async (promptText: string) => {
      await executeCoachTurn(promptText, false);
    },
    [executeCoachTurn]
  );

  const retryCoachPrompt = useCallback(
    async (promptText: string) => {
      await executeCoachTurn(promptText, true);
    },
    [executeCoachTurn]
  );

  const clearCoachMessages = useCallback(async () => {
    if (!user) return;
    await clearCoachMessagesInDb(user.uid);
    setCoachError(null);
  }, [user]);

  const value = useMemo<AppContextValue>(
    () => ({
      settings,
      settingsLoading,
      settingsSaving,
      settingsError,
      updateSettings,
      updateNotificationSettings,
      updatePrivacySettings,
      updateDeviceSettings,
      profile,
      profileLoading,
      profileSaving,
      profileError,
      saveUserProfileAndGoals,
      hardwareStatus,
      hardwareDevices,
      hardwareLoading,
      hardwareError,
      refreshHardwareDevices,
      setHardwareDevicesState: setHardwareDevices,
      activeWorkoutConfig,
      savedConfigs: savedWorkouts,
      workoutsLoading,
      workoutsMutating,
      workoutsError,
      createSavedWorkout,
      updateSavedWorkout,
      duplicateSavedWorkoutByConfig,
      deleteSavedWorkoutById,
      setActiveWorkoutConfig,
      workoutCards,
      cardsLoading,
      cardsMutating,
      cardsError,
      createWorkoutCard: createCard,
      createCardFromWorkout,
      updateWorkoutCard: updateCard,
      duplicateWorkoutCard: duplicateCard,
      archiveWorkoutCard: archiveCard,
      restoreWorkoutCard: restoreCard,
      toggleFavoriteWorkoutCard: toggleFavoriteCard,
      deleteWorkoutCard: deleteCard,
      workoutPlans,
      activeWorkoutPlan,
      plansLoading,
      plansMutating,
      plansError,
      createWorkoutPlan: createPlan,
      updateWorkoutPlanById: savePlanUpdates,
      activateWorkoutPlanById: setPlanActive,
      deleteWorkoutPlanById: removePlan,
      activeSession,
      lastCompletionSummary,
      clearLastCompletionSummary,
      sessionLoading,
      sessionMutating,
      sessionError,
      startWorkoutSession,
      logWorkoutSet: logSet,
      skipWorkoutSet: skipSet,
      skipWorkoutExercise: skipExercise,
      pauseActiveSession: pauseSession,
      resumeActiveSession: resumeSession,
      cancelActiveSession: cancelSession,
      completeActiveSession,
      workoutHistory,
      historyLoading,
      historyError,
      personalRecords,
      recordsLoading,
      recordsError,
      coachMessages,
      coachHealth,
      coachSending,
      coachError,
      sendCoachPrompt,
      retryCoachPrompt,
      clearCoachMessages,
      sidebarCollapsed,
      setSidebarCollapsed,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      settings,
      settingsLoading,
      settingsSaving,
      settingsError,
      updateSettings,
      updateNotificationSettings,
      updatePrivacySettings,
      updateDeviceSettings,
      profile,
      profileLoading,
      profileSaving,
      profileError,
      saveUserProfileAndGoals,
      hardwareStatus,
      hardwareDevices,
      hardwareLoading,
      hardwareError,
      refreshHardwareDevices,
      activeWorkoutConfig,
      savedWorkouts,
      workoutsLoading,
      workoutsMutating,
      workoutsError,
      createSavedWorkout,
      updateSavedWorkout,
      duplicateSavedWorkoutByConfig,
      deleteSavedWorkoutById,
      workoutCards,
      cardsLoading,
      cardsMutating,
      cardsError,
      createCard,
      createCardFromWorkout,
      updateCard,
      duplicateCard,
      archiveCard,
      restoreCard,
      toggleFavoriteCard,
      deleteCard,
      workoutPlans,
      activeWorkoutPlan,
      plansLoading,
      plansMutating,
      plansError,
      createPlan,
      savePlanUpdates,
      setPlanActive,
      removePlan,
      activeSession,
      lastCompletionSummary,
      clearLastCompletionSummary,
      sessionLoading,
      sessionMutating,
      sessionError,
      startWorkoutSession,
      logSet,
      skipSet,
      skipExercise,
      pauseSession,
      resumeSession,
      cancelSession,
      completeActiveSession,
      workoutHistory,
      historyLoading,
      historyError,
      personalRecords,
      recordsLoading,
      recordsError,
      coachMessages,
      coachHealth,
      coachSending,
      coachError,
      sendCoachPrompt,
      retryCoachPrompt,
      clearCoachMessages,
      sidebarCollapsed,
      toasts,
      pushToast,
      dismissToast,
    ]
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used within AppStateProvider');
  }
  return ctx;
}
