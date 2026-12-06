import { Timestamp } from 'firebase/firestore';
import {
  ExecutionMode,
  LegacyMuscleCategory,
  MuscleCategory,
  PlanSplitType,
  SessionStatus,
  ThemeMode,
  WeightUnit,
  WorkoutCategory,
} from './index';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface FirestoreUserProfileDoc {
  uid: string;
  fullName: string;
  email: string;
  photoURL?: string | null;
  fitnessGoal: 'Strength' | 'Hypertrophy' | 'Endurance' | 'General Fitness';
  weeklyTargetSessions: number;
  preferredSplit: string;
  preferredUnit: WeightUnit;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface FirestorePinItem {
  pinNumber: 1 | 2 | 3 | 4;
  enabled: boolean;
  weight: number;
  repetitions: number;
}

export interface FirestoreWorkoutExerciseItem {
  id: string;
  exerciseId: string;
  exerciseName: string;
  machineId: string;
  machineName: string;
  targetMuscleGroup: MuscleCategory;
  restSeconds: number;
  notes?: string;
  pins: [FirestorePinItem, FirestorePinItem, FirestorePinItem, FirestorePinItem];
}

export interface FirestoreWorkoutCardDoc {
  cardId: string;
  uid: string;
  name: string;
  description: string;
  category: WorkoutCategory;
  exercises: FirestoreWorkoutExerciseItem[];
  estimatedDurationMinutes: number;
  status: 'active' | 'draft' | 'archived';
  isFavorite: boolean;
  version: number;
  lastPerformedAt: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface FirestoreWorkoutDoc {
  workoutId: string;
  uid: string;
  workoutName: string;
  category?: WorkoutCategory;
  isDraft?: boolean;
  machineId: string;
  machineName: string;
  exerciseName: string;
  targetMuscleGroup: LegacyMuscleCategory;
  pins: [FirestorePinItem, FirestorePinItem, FirestorePinItem, FirestorePinItem];
  exercises?: FirestoreWorkoutExerciseItem[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface FirestorePlannedWorkoutDay {
  dayId: string;
  dayLabel: string;
  dayOfWeek: string;
  workoutId: string;
  workoutName: string;
  completedSessionId: string | null;
  lastCompletedAt: string | null;
}

export interface FirestoreWorkoutPlanDoc {
  planId: string;
  uid: string;
  planName: string;
  splitType: PlanSplitType;
  description: string;
  isActive: boolean;
  days: FirestorePlannedWorkoutDay[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface FirestoreRecordedSetEntry {
  setNumber: number;
  pinNumber: 1 | 2 | 3 | 4;
  targetWeightKg: number;
  targetReps: number;
  actualWeightKg: number | null;
  actualReps: number | null;
  completed: boolean;
  skipped?: boolean;
  skippedAt?: string | null;
  completedAt: string | null;
  executionMode: ExecutionMode;
}

export interface FirestoreSessionExerciseProgress {
  itemId: string;
  exerciseId: string;
  exerciseName: string;
  machineId: string;
  machineName: string;
  targetMuscleGroup: MuscleCategory;
  restSeconds: number;
  notes?: string;
  sets: FirestoreRecordedSetEntry[];
}

export interface FirestoreSessionCardSnapshot {
  cardId: string;
  version: number;
  name: string;
  description: string;
  category: WorkoutCategory;
  estimatedDurationMinutes: number;
  exercises: FirestoreWorkoutExerciseItem[];
  capturedAt: string;
}

export interface FirestoreWorkoutSessionDoc {
  sessionId: string;
  uid: string;
  workoutId: string;
  workoutName: string;
  category: WorkoutCategory;
  status: SessionStatus;
  executionMode: ExecutionMode;
  planId: string | null;
  planDayId: string | null;
  sourceCardId?: string | null;
  sourceCardVersion?: number | null;
  sourceCardName?: string | null;
  configSnapshot?: FirestoreSessionCardSnapshot | null;
  startedAt: string;
  pausedAt: string | null;
  completedAt: Timestamp | null;
  accumulatedActiveSeconds: number;
  currentExerciseIndex: number;
  currentSetIndex: number;
  exercises: FirestoreSessionExerciseProgress[];
  totalPlannedSets: number;
  completedSetsCount: number;
  skippedSetsCount?: number;
  totalReps: number;
  totalVolumeKg: number;
  maxWeightKg: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface FirestoreHistoryExerciseSummary {
  exerciseId: string;
  exerciseName: string;
  machineId: string;
  machineName: string;
  category: MuscleCategory;
  completedSets: number;
  skippedSets?: number;
  incompleteSets?: number;
  totalReps: number;
  totalVolumeKg: number;
  maxWeightKg: number;
  sets: FirestoreRecordedSetEntry[];
}

export interface FirestoreWorkoutHistoryDoc {
  historyId: string;
  sessionId?: string;
  workoutId?: string;
  sourceCardId?: string | null;
  sourceCardVersion?: number | null;
  sourceCardName?: string | null;
  uid: string;
  workoutName: string;
  machineId: string;
  machineName: string;
  category: LegacyMuscleCategory;
  executionMode?: ExecutionMode;
  durationSeconds: number;
  completedSetsCount?: number;
  skippedSetsCount?: number;
  totalReps: number;
  totalVolumeKg: number;
  maxWeightKg: number;
  pins: [FirestorePinItem, FirestorePinItem, FirestorePinItem, FirestorePinItem];
  exercises?: FirestoreHistoryExerciseSummary[];
  completedAt: Timestamp;
}

export interface FirestoreUserPreferencesDoc {
  uid: string;
  unit: WeightUnit;
  theme: ThemeMode;
  notifications: {
    workoutReminders: boolean;
    restTimerCue: boolean;
    pinChangeAlert: boolean;
  };
  privacy: {
    analyticsOptIn: boolean;
    shareProgressWithCoach: boolean;
  };
  device: {
    autoReconnectBle: boolean;
    scanTimeoutSeconds: number;
  };
  fitnessPreferences: {
    warmUpReminder: boolean;
    autoProgressionOptIn: boolean;
  };
  updatedAt: Timestamp;
}

export interface FirestorePersonalRecordDoc {
  recordId: string;
  uid: string;
  exerciseId?: string;
  exerciseName?: string;
  machineId: string;
  category?: MuscleCategory;
  maxWeightKg: number;
  maxReps: number;
  maxVolumeKg?: number;
  maxSets?: number;
  achievedAt?: Timestamp;
  updatedAt: Timestamp;
}

export interface FirestoreCoachMessageDoc {
  messageId: string;
  uid: string;
  sender: 'user' | 'assistant' | 'system_notice';
  content: string;
  model?: string | null;
  createdAt: Timestamp;
}
