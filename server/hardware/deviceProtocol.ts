import crypto from 'node:crypto';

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
  pinNumber: 1 | 2 | 3 | 4;
  requestedWeightKg: number | null;
  verifiedWeightKg: number | null;
  engaged: boolean;
  lastVerifiedAt: string | null;
}

export type TelemetrySource = 'HARDWARE' | 'WOKWI_SIMULATION';

export interface DeviceSensorSnapshot {
  simulated?: boolean;
  telemetrySource?: TelemetrySource;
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
    activePin: 1 | 2 | 3 | 4 | null;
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
  pinNumber: 1 | 2 | 3 | 4;
  requestedWeightKg: number;
  targetReps: number;
  status: CommandStatus;
  requestedAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  executingAt: string | null;
  completedAt: string | null;
  verifiedPositionPin: 1 | 2 | 3 | 4 | null;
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
  currentPin: 1 | 2 | 3 | 4 | null;
  requestedPin: 1 | 2 | 3 | 4 | null;
  pins: [PinPositionState, PinPositionState, PinPositionState, PinPositionState];
  sensors: DeviceSensorSnapshot;
  safety: SafetyEvaluationResult;
  recentCommands: PinCommandRecord[];
  errorLogs: DeviceErrorEntry[];
  lastConfirmedOperation: string | null;
}

export const HEARTBEAT_TIMEOUT_MS = 12_000;
export const COMMAND_TTL_MS = 15_000;
export const DEVICE_TIMESTAMP_SKEW_MS = 90_000;

export const MACHINE_CATALOGUE_BOUNDS: Record<
  string,
  { min: number; max: number; step: number; validWeights: number[] }
> = {
  'lat-pulldown': {
    min: 10,
    max: 100,
    step: 5,
    validWeights: [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100],
  },
  'seated-row': {
    min: 10,
    max: 110,
    step: 5,
    validWeights: [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110],
  },
  'chest-press': {
    min: 12.5,
    max: 92.5,
    step: 5,
    validWeights: [12.5, 17.5, 22.5, 27.5, 32.5, 37.5, 42.5, 47.5, 52.5, 57.5, 62.5, 67.5, 72.5, 77.5, 82.5, 87.5, 92.5],
  },
  'incline-cable-fly': {
    min: 5,
    max: 50,
    step: 2.5,
    validWeights: [5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 35, 40, 45, 50],
  },
  'shoulder-press': {
    min: 7.5,
    max: 77.5,
    step: 5,
    validWeights: [7.5, 12.5, 17.5, 22.5, 27.5, 32.5, 37.5, 42.5, 47.5, 52.5, 57.5, 62.5, 67.5, 72.5, 77.5],
  },
  'cable-bicep-curl': {
    min: 5,
    max: 45,
    step: 2.5,
    validWeights: [5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 32.5, 35, 40, 45],
  },
  'cable-tricep-station': {
    min: 5,
    max: 55,
    step: 2.5,
    validWeights: [5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 35, 40, 45, 50, 55],
  },
  'leg-extension': {
    min: 15,
    max: 120,
    step: 5,
    validWeights: [15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 110, 120],
  },
  'leg-curl': {
    min: 10,
    max: 100,
    step: 5,
    validWeights: [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100],
  },
  'cable-core-station': {
    min: 7.5,
    max: 70,
    step: 2.5,
    validWeights: [7.5, 10, 12.5, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70],
  },
};

export function createDefaultSensors(): DeviceSensorSnapshot {
  return {
    simulated: false,
    telemetrySource: 'HARDWARE',
    mpu6050: {
      status: 'UNVERIFIED',
      accelMagnitudeG: 0,
      motionDetected: false,
      repPhase: 'IDLE',
      repCount: 0,
      lastSampleAt: null,
    },
    tof: {
      status: 'UNVERIFIED',
      distanceMm: null,
      baselineRestMm: null,
      stackAtRest: false,
      loadDetected: false,
      lastSampleAt: null,
    },
    positionFeedback: {
      mode: 'unverified',
      status: 'UNVERIFIED',
      calibrated: false,
      activePin: null,
      motorCurrentMa: 0,
      motorTempC: null,
      lastSampleAt: null,
    },
  };
}

export function createDefaultPins(): [
  PinPositionState,
  PinPositionState,
  PinPositionState,
  PinPositionState,
] {
  return [
    { pinNumber: 1, requestedWeightKg: null, verifiedWeightKg: null, engaged: false, lastVerifiedAt: null },
    { pinNumber: 2, requestedWeightKg: null, verifiedWeightKg: null, engaged: false, lastVerifiedAt: null },
    { pinNumber: 3, requestedWeightKg: null, verifiedWeightKg: null, engaged: false, lastVerifiedAt: null },
    { pinNumber: 4, requestedWeightKg: null, verifiedWeightKg: null, engaged: false, lastVerifiedAt: null },
  ];
}

export function isHeartbeatFresh(lastHeartbeatAt: string | null, nowMs = Date.now()): boolean {
  if (!lastHeartbeatAt) return false;
  const t = new Date(lastHeartbeatAt).getTime();
  return Number.isFinite(t) && nowMs - t <= HEARTBEAT_TIMEOUT_MS;
}

export function evaluateSafetyInterlocks(params: {
  status: HardwareDeviceStatus;
  lastHeartbeatAt: string | null;
  eStopEngaged: boolean;
  actuatorVerified: boolean;
  sensors: DeviceSensorSnapshot;
  commands: PinCommandRecord[];
  nowMs?: number;
}): SafetyEvaluationResult {
  const nowMs = params.nowMs ?? Date.now();
  const heartbeatFresh = isHeartbeatFresh(params.lastHeartbeatAt, nowMs);
  const deviceOnlineAndFresh = params.status === 'ONLINE' && heartbeatFresh;
  const eStopReleased = !params.eStopEngaged && params.status !== 'SAFETY_LOCKED';
  const weightStackAtRest =
    params.sensors.tof.status === 'HEALTHY' && params.sensors.tof.stackAtRest;
  const noActiveCableTension =
    !params.sensors.tof.loadDetected && !params.sensors.mpu6050.motionDetected;
  const actuatorPinsVerified = params.actuatorVerified === true;
  const sensorsHealthyAndCalibrated =
    params.sensors.mpu6050.status === 'HEALTHY' &&
    params.sensors.tof.status === 'HEALTHY' &&
    params.sensors.positionFeedback.status === 'HEALTHY' &&
    params.sensors.positionFeedback.calibrated;
  const motorWithinThermalAndCurrentLimits =
    params.sensors.positionFeedback.motorCurrentMa < 1800 &&
    (params.sensors.positionFeedback.motorTempC === null ||
      params.sensors.positionFeedback.motorTempC < 75);
  const noConflictingCommandInFlight = !params.commands.some(
    (c) => c.status === 'PENDING' || c.status === 'ACCEPTED' || c.status === 'EXECUTING'
  );

  const blockingReasons: string[] = [];
  if (!deviceOnlineAndFresh) {
    blockingReasons.push('ESP32-C3 controller is offline or heartbeat is stale.');
  }
  if (!eStopReleased) {
    blockingReasons.push('Physical Emergency Stop (E-Stop) or safety lock is engaged.');
  }
  if (!actuatorPinsVerified) {
    blockingReasons.push(
      'Actuator GPIO pinout and motor driver specs are unverified (firmware safety lock active).'
    );
  }
  if (!weightStackAtRest) {
    blockingReasons.push('ToF sensor has not confirmed weight stack is resting on base.');
  }
  if (!noActiveCableTension) {
    blockingReasons.push('Weight stack is under tension or in motion — pin movement prohibited.');
  }
  if (!sensorsHealthyAndCalibrated) {
    blockingReasons.push(
      'Sensors (MPU6050, ToF, or position feedback) are uncalibrated or in fault state.'
    );
  }
  if (!motorWithinThermalAndCurrentLimits) {
    blockingReasons.push('Motor current or temperature exceeds safe limits.');
  }
  if (!noConflictingCommandInFlight) {
    blockingReasons.push('Another selector-pin actuation command is already in flight.');
  }
  if (params.sensors.simulated === true || params.sensors.telemetrySource === 'WOKWI_SIMULATION') {
    blockingReasons.push(
      'Telemetry source is Wokwi virtual simulation — physical motor actuation prohibited.'
    );
  }

  return {
    safeToActuate: blockingReasons.length === 0,
    blockingReasons,
    checks: {
      deviceOnlineAndFresh,
      eStopReleased,
      weightStackAtRest,
      noActiveCableTension,
      actuatorPinsVerified,
      sensorsHealthyAndCalibrated,
      motorWithinThermalAndCurrentLimits,
      noConflictingCommandInFlight,
    },
  };
}

export function validateMachinePinTarget(params: {
  machineId: string;
  pinNumber: number;
  weightKg: number;
  targetReps: number;
}): { valid: boolean; error?: string } {
  if (!Number.isInteger(params.pinNumber) || params.pinNumber < 1 || params.pinNumber > 4) {
    return { valid: false, error: 'Selector pin must be 1, 2, 3, or 4.' };
  }
  if (!Number.isInteger(params.targetReps) || params.targetReps < 1 || params.targetReps > 50) {
    return { valid: false, error: 'Target repetitions must be an integer between 1 and 50.' };
  }
  const machineBounds = MACHINE_CATALOGUE_BOUNDS[params.machineId];
  if (!machineBounds) {
    return { valid: false, error: `Unsupported machine ID "${params.machineId}".` };
  }
  if (!machineBounds.validWeights.includes(params.weightKg)) {
    return {
      valid: false,
      error: `Weight ${params.weightKg} kg is invalid for ${params.machineId} (${machineBounds.min}–${machineBounds.max} kg).`,
    };
  }
  return { valid: true };
}

export function isValidCommandTransition(from: CommandStatus, to: CommandStatus): boolean {
  const allowed: Record<CommandStatus, CommandStatus[]> = {
    PENDING: ['ACCEPTED', 'EXECUTING', 'COMPLETED', 'REJECTED', 'FAILED', 'EXPIRED'],
    ACCEPTED: ['EXECUTING', 'COMPLETED', 'REJECTED', 'FAILED', 'EXPIRED'],
    EXECUTING: ['COMPLETED', 'REJECTED', 'FAILED', 'EXPIRED'],
    COMPLETED: [],
    REJECTED: [],
    FAILED: [],
    EXPIRED: [],
  };
  return allowed[from].includes(to);
}

export function signDevicePayload(secret: string, timestamp: string, rawBody: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');
}

export function verifyDeviceHmac(params: {
  secret: string;
  timestamp: string;
  rawBody: string;
  providedHex: string;
  nowMs?: number;
}): { valid: boolean; error?: string } {
  const nowMs = params.nowMs ?? Date.now();
  const tsNum = Number(params.timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(nowMs - tsNum) > DEVICE_TIMESTAMP_SKEW_MS) {
    return { valid: false, error: 'Device timestamp is missing or outside replay window.' };
  }

  const expectedHex = signDevicePayload(params.secret, params.timestamp, params.rawBody);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(params.providedHex.trim().toLowerCase(), 'hex');

  if (expectedBuf.length !== providedBuf.length || expectedBuf.length === 0) {
    return { valid: false, error: 'Invalid device HMAC signature format.' };
  }

  if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return { valid: false, error: 'Device HMAC signature verification failed.' };
  }
  return { valid: true };
}
