export type MuscleCategory =
  | 'Back'
  | 'Chest'
  | 'Shoulders'
  | 'Biceps'
  | 'Triceps'
  | 'Legs'
  | 'Core';

export type LegacyMuscleCategory = MuscleCategory | 'Arms';

export type WeightUnit = 'kg' | 'lb';

export type ThemeMode = 'obsidian' | 'charcoal' | 'light';

export type PinNumber = 1 | 2 | 3 | 4;

export type WorkoutCategory = MuscleCategory | 'Full Body' | 'Push' | 'Pull' | 'Upper' | 'Lower' | 'Custom';

export type SessionStatus =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'PAUSED'
  | 'COMPLETED'
  | 'CANCELLED';

export type ExecutionMode = 'manual' | 'hardware';

export type PlanSplitType =
  | 'Push Day'
  | 'Pull Day'
  | 'Leg Day'
  | 'Full Body'
  | 'Custom Workout';

export interface Machine {
  id: string;
  name: string;
  category: MuscleCategory;
  targetMuscles: string[];
  secondaryMuscles: string[];
  shortDescription: string;
  fullDescription: string;
  instructions: string[];
  imageUrl: string;
  resistanceCatalogueKg: number[];
  minWeightKg: number;
  maxWeightKg: number;
  incrementKg: number;
  controllerModel: string;
  pinCount: 4;
}

export interface ExerciseRecommendedInfo {
  sets: string;
  reps: string;
  restSeconds: number;
  tempo: string;
  coachingNote: string;
}

export interface Exercise {
  id: string;
  name: string;
  machineId: string;
  machineName: string;
  category: MuscleCategory;
  targetMuscleGroup: string;
  secondaryMuscles: string[];
  description: string;
  instructions: string[];
  recommended: ExerciseRecommendedInfo;
  resistanceCatalogueKg: number[];
  minWeightKg: number;
  maxWeightKg: number;
  incrementKg: number;
  availablePins: 4;
  imageUrl: string;
}

export interface SelectorPinConfig {
  pinNumber: PinNumber;
  enabled: boolean;
  weightKg: number;
  targetReps: number;
}

export type WorkoutCardStatus = 'active' | 'draft' | 'archived';

export interface WorkoutExerciseConfig {
  id: string;
  exerciseId: string;
  exerciseName: string;
  machineId: string;
  machineName: string;
  targetMuscleGroup: MuscleCategory;
  restSeconds: number;
  notes?: string;
  pins: [SelectorPinConfig, SelectorPinConfig, SelectorPinConfig, SelectorPinConfig];
}

export interface WorkoutCard {
  id: string;
  uid?: string;
  name: string;
  description: string;
  category: WorkoutCategory;
  exercises: WorkoutExerciseConfig[];
  estimatedDurationMinutes: number;
  status: WorkoutCardStatus;
  isFavorite: boolean;
  version: number;
  lastPerformedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutConfig {
  id: string;
  workoutName: string;
  category?: WorkoutCategory;
  isDraft?: boolean;
  machineId: string;
  exercises?: WorkoutExerciseConfig[];
  pins: [SelectorPinConfig, SelectorPinConfig, SelectorPinConfig, SelectorPinConfig];
  createdAt: string;
}

export interface PinValidationError {
  pinNumber: PinNumber;
  weightError?: string;
  repsError?: string;
}

export interface ExerciseValidationError {
  itemId: string;
  exerciseError?: string;
  restError?: string;
  generalError?: string;
  pinErrors: Record<PinNumber, PinValidationError>;
}

export interface WorkoutValidationResult {
  valid: boolean;
  workoutNameError?: string;
  machineError?: string;
  generalError?: string;
  pinErrors: Record<PinNumber, PinValidationError>;
  exerciseErrors?: Record<string, ExerciseValidationError>;
}

export interface WorkoutSummary {
  exerciseCount?: number;
  enabledPinCount: number;
  totalReps: number;
  totalVolumeKg: number;
  minWeightKg: number;
  maxWeightKg: number;
  estimatedRestSeconds?: number;
  orderedEnabledPins: SelectorPinConfig[];
}

export interface PlannedWorkoutItem {
  dayId: string;
  dayLabel: string;
  dayOfWeek: string;
  workoutId: string;
  workoutName: string;
  completedSessionId: string | null;
  lastCompletedAt: string | null;
}

export interface WorkoutPlan {
  id: string;
  planName: string;
  splitType: PlanSplitType;
  description: string;
  isActive: boolean;
  days: PlannedWorkoutItem[];
  createdAt: string;
  updatedAt: string;
}

export interface RecordedSetEntry {
  setNumber: number;
  pinNumber: PinNumber;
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

export interface SessionExerciseProgress {
  itemId: string;
  exerciseId: string;
  exerciseName: string;
  machineId: string;
  machineName: string;
  targetMuscleGroup: MuscleCategory;
  restSeconds: number;
  notes?: string;
  sets: RecordedSetEntry[];
}

export interface SessionCardSnapshot {
  cardId: string;
  version: number;
  name: string;
  description: string;
  category: WorkoutCategory;
  estimatedDurationMinutes: number;
  exercises: WorkoutExerciseConfig[];
  capturedAt: string;
}

export interface WorkoutSession {
  id: string;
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
  configSnapshot?: SessionCardSnapshot | null;
  startedAt: string;
  pausedAt: string | null;
  completedAt: string | null;
  accumulatedActiveSeconds: number;
  currentExerciseIndex: number;
  currentSetIndex: number;
  exercises: SessionExerciseProgress[];
  totalPlannedSets: number;
  completedSetsCount: number;
  skippedSetsCount?: number;
  totalReps: number;
  totalVolumeKg: number;
  maxWeightKg: number;
  updatedAt: string;
}

export interface PersonalRecordItem {
  recordId: string;
  exerciseId: string;
  exerciseName: string;
  machineId: string;
  category: MuscleCategory;
  maxWeightKg: number;
  maxReps: number;
  maxVolumeKg: number;
  maxSets: number;
  achievedAt: string;
}

export type HardwareConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'safety_locked'
  | 'error'
  | 'pending_integration';

export type HardwareDeviceStatus =
  | 'NOT_PAIRED'
  | 'OFFLINE'
  | 'CONNECTING'
  | 'ONLINE'
  | 'ERROR'
  | 'SAFETY_LOCKED';

export type CommandStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'EXECUTING'
  | 'COMPLETED'
  | 'REJECTED'
  | 'FAILED'
  | 'EXPIRED';

export type PositionFeedbackMode = 'encoder' | 'hall_effect' | 'limit_switches' | 'unverified';
export type SensorHealthState = 'HEALTHY' | 'CALIBRATING' | 'UNVERIFIED' | 'FAULT';

export interface PinPositionState {
  pinNumber: PinNumber;
  requestedWeightKg: number | null;
  verifiedWeightKg: number | null;
  engaged: boolean;
  lastVerifiedAt: string | null;
}

export interface DeviceSensorSnapshot {
  simulated?: boolean;
  telemetrySource?: 'HARDWARE' | 'WOKWI_SIMULATION';
  mpu6050: {
    status: SensorHealthState;
    accelMagnitudeG: number;
    motionDetected: boolean;
    repPhase: 'IDLE' | 'CONCENTRIC' | 'ECCENTRIC' | 'FAULT';
    repCount: number;
    lastSampleAt: string | null;
  };
  tof: {
    status: SensorHealthState;
    distanceMm: number | null;
    baselineRestMm: number | null;
    stackAtRest: boolean;
    loadDetected: boolean;
    lastSampleAt: string | null;
  };
  positionFeedback: {
    mode: PositionFeedbackMode;
    status: SensorHealthState;
    calibrated: boolean;
    activePin: PinNumber | null;
    motorCurrentMa: number;
    motorTempC: number | null;
    lastSampleAt: string | null;
  };
}

export interface SafetyInterlockChecks {
  deviceOnlineAndFresh: boolean;
  eStopReleased: boolean;
  weightStackAtRest: boolean;
  noActiveCableTension: boolean;
  actuatorPinsVerified: boolean;
  sensorsHealthyAndCalibrated: boolean;
  motorWithinThermalAndCurrentLimits: boolean;
  noConflictingCommandInFlight: boolean;
}

export interface SafetyEvaluationResult {
  safeToActuate: boolean;
  blockingReasons: string[];
  checks: SafetyInterlockChecks;
}

export interface PinCommandRecord {
  commandId: string;
  requestId: string;
  deviceId: string;
  ownerUid: string;
  machineId: string;
  pinNumber: PinNumber;
  requestedWeightKg: number;
  targetReps: number;
  status: CommandStatus;
  requestedAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  executingAt: string | null;
  completedAt: string | null;
  verifiedPositionPin: PinNumber | null;
  verifiedWeightKg: number | null;
  reason: string | null;
}

export interface DeviceErrorEntry {
  id: string;
  timestamp: string;
  code: string;
  severity: 'WARN' | 'ERROR' | 'CRITICAL';
  message: string;
  module: string;
}

export interface HardwareDeviceSnapshot {
  deviceId: string;
  deviceName: string;
  ownerUid: string;
  machineId: string;
  status: HardwareDeviceStatus;
  firmwareVersion: string;
  actuatorVerified: boolean;
  wifiRssiDbm: number | null;
  lastHeartbeatAt: string | null;
  pairedAt: string;
  eStopEngaged: boolean;
  safetyLockReason: string | null;
  currentPin: PinNumber | null;
  requestedPin: PinNumber | null;
  pins: [PinPositionState, PinPositionState, PinPositionState, PinPositionState];
  sensors: DeviceSensorSnapshot;
  safety: SafetyEvaluationResult;
  recentCommands: PinCommandRecord[];
  errorLogs: DeviceErrorEntry[];
  lastConfirmedOperation: string | null;
}

export interface HardwareStatus {
  connectionState: HardwareConnectionState;
  deviceName: string | null;
  firmwareVersion: string | null;
  lastConfirmedOperation: string | null;
  eStopEngaged: boolean;
  machineStateLabel: string;
  pairedDevicesCount?: number;
  onlineDevicesCount?: number;
}

export interface WorkoutHistoryExerciseSummary {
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
  sets: RecordedSetEntry[];
}

export interface WorkoutSessionRecord {
  id: string;
  sessionId?: string;
  workoutId?: string;
  sourceCardId?: string | null;
  sourceCardVersion?: number | null;
  sourceCardName?: string | null;
  workoutName: string;
  machineId: string;
  machineName: string;
  category: MuscleCategory;
  executionMode: ExecutionMode;
  completedAt: string;
  durationSeconds: number;
  completedSetsCount: number;
  skippedSetsCount?: number;
  totalReps: number;
  totalVolumeKg: number;
  maxWeightKg: number;
  pins: SelectorPinConfig[];
  exercises?: WorkoutHistoryExerciseSummary[];
}

export interface WorkoutCardComparison {
  previousSessionId: string;
  previousCompletedAt: string;
  volumeDeltaKg: number;
  repsDelta: number;
  durationDeltaSeconds: number;
  maxWeightDeltaKg: number;
  completedSetsDelta: number;
}

export interface SessionCompletionSummary {
  sessionId: string;
  historyId: string;
  workoutName: string;
  sourceCardId: string | null;
  sourceCardVersion: number | null;
  sourceCardName: string | null;
  executionMode: ExecutionMode;
  completedAt: string;
  durationSeconds: number;
  totalPlannedSets: number;
  completedSetsCount: number;
  skippedSetsCount: number;
  incompleteSetsCount: number;
  totalReps: number;
  totalVolumeKg: number;
  maxWeightKg: number;
  completedExercises: WorkoutHistoryExerciseSummary[];
  newPersonalRecordsCount: number;
  improvedPrExerciseIds: string[];
  previousComparison: WorkoutCardComparison | null;
}

export interface CoachMessage {
  id: string;
  sender: 'user' | 'assistant' | 'system_notice';
  content: string;
  timestamp: string;
  model?: string | null;
}

export interface CoachHealthStatus {
  configured: boolean;
  model: string;
  status: 'ready' | 'unconfigured';
  message: string;
}

export interface WorkoutAnalysisResult {
  headline: string;
  consistencyScore: number;
  consistencyAssessment: string;
  progressionTrend: 'improving' | 'plateaued' | 'declining' | 'insufficient_data';
  progressionSummary: string;
  stagnationAlerts: Array<{
    target: string;
    finding: string;
    actionableFix: string;
  }>;
  muscleBalanceObservations: string[];
  pinAndRestObservations: string[];
  sarcasticSummary: string;
  safetyDisclaimer: string;
}

export interface ProgressionRecommendationItem {
  id: string;
  targetType?: 'workout' | 'card';
  workoutId: string;
  cardId?: string | null;
  workoutName: string;
  exerciseName: string;
  machineId: string;
  pinNumber: PinNumber;
  currentWeightKg: number;
  recommendedWeightKg: number;
  currentReps: number;
  recommendedReps: number;
  rationale: string;
  confidence: 'high' | 'moderate' | 'conservative';
  safetyNote: string;
}

export interface ProgressionRecommendationsResult {
  overview: string;
  recommendations: ProgressionRecommendationItem[];
  safetyDisclaimer: string;
}

export interface FitnessGoals {
  primaryGoal: 'Strength' | 'Hypertrophy' | 'Endurance' | 'General Fitness';
  weeklyTargetSessions: number;
  preferredSplit: string;
  autoProgressionOptIn: boolean;
  warmUpReminder: boolean;
}

export interface UserPreviewProfile {
  uid?: string;
  displayName: string;
  email: string | null;
  photoURL?: string | null;
  emailVerified?: boolean;
  authStatus: 'authenticated' | 'unauthenticated_preview';
  goals: FitnessGoals;
}

export interface AppSettings {
  theme: ThemeMode;
  unit: WeightUnit;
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
}

export interface ToastNotice {
  id: string;
  title: string;
  description?: string;
  variant: 'info' | 'warning' | 'error' | 'success';
}
