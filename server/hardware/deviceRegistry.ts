import crypto from 'node:crypto';
import type { Response } from 'express';
import {
  deleteFirestoreDocAsUser,
  listFirestoreCollectionAsUser,
  upsertFirestoreDocAsUser,
} from '../firebase/firestoreRest.ts';
import {
  COMMAND_TTL_MS,
  createDefaultPins,
  createDefaultSensors,
  DEVICE_TIMESTAMP_SKEW_MS,
  evaluateSafetyInterlocks,
  isHeartbeatFresh,
  isValidCommandTransition,
  MACHINE_CATALOGUE_BOUNDS,
  validateMachinePinTarget,
  verifyDeviceHmac,
  type CommandStatus,
  type DeviceErrorEntry,
  type DeviceSensorSnapshot,
  type HardwareDeviceSnapshot,
  type HardwareDeviceStatus,
  type PinCommandRecord,
  type PinPositionState,
  type PositionFeedbackMode,
  type SensorHealthState,
} from './deviceProtocol.ts';
import {
  createNetlifyHardwarePersistenceAdapter,
  decryptDeviceSecretFromStore,
  encryptDeviceSecretForStore,
  type HardwarePersistenceAdapter,
  type PersistedDeviceRecord,
  type PersistedPairingChallenge,
} from './deviceStateStore.ts';

interface PairingChallenge {
  pairingCode: string;
  ownerUid: string;
  machineId: string;
  deviceName: string;
  createdAtMs: number;
  expiresAtMs: number;
  claimed: boolean;
}

interface StoredDeviceRecord {
  deviceId: string;
  deviceName: string;
  ownerUid: string;
  machineId: string;
  deviceSecretHash: string;
  deviceSecretRuntime: string;
  status: HardwareDeviceStatus;
  firmwareVersion: string;
  actuatorVerified: boolean;
  wifiRssiDbm: number | null;
  lastHeartbeatAt: string | null;
  pairedAt: string;
  eStopEngaged: boolean;
  softwareEstopLatched: boolean;
  safetyLockReason: string | null;
  currentPin: 1 | 2 | 3 | 4 | null;
  requestedPin: 1 | 2 | 3 | 4 | null;
  pins: [PinPositionState, PinPositionState, PinPositionState, PinPositionState];
  sensors: DeviceSensorSnapshot;
  commands: PinCommandRecord[];
  seenRequestIds: Set<string>;
  seenAuthNonces: Map<string, number>;
  errorLogs: DeviceErrorEntry[];
  lastConfirmedOperation: string | null;
}

const PAIRING_TTL_MS = 10 * 60_000;

function getServerPepper(): string {
  return process.env.SMARTGYM_SERVER_PEPPER || 'smartgym-dev-pepper';
}

function hashSecret(secret: string): string {
  return crypto
    .createHash('sha256')
    .update(`${getServerPepper()}:${secret}`)
    .digest('hex');
}

function generatePairingCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function generateDeviceSecret(): string {
  return `sgdev_${crypto.randomBytes(24).toString('hex')}`;
}

export class HardwareDeviceRegistry {
  private readonly devices = new Map<string, StoredDeviceRecord>();
  private readonly challenges = new Map<string, PairingChallenge>();
  private readonly sseClients = new Map<string, Set<Response>>();
  private readonly hydratedUsers = new Set<string>();
  private readonly persistence: HardwarePersistenceAdapter | null;
  private watchdogTimer: ReturnType<typeof setInterval> | null = null;

  constructor(persistence: HardwarePersistenceAdapter | null = null) {
    this.persistence = persistence;
  }

  startWatchdog(): void {
    if (this.watchdogTimer) return;
    this.watchdogTimer = setInterval(() => {
      this.runWatchdogTick();
    }, 3_000);
    if (typeof this.watchdogTimer.unref === 'function') {
      this.watchdogTimer.unref();
    }
  }

  runWatchdogTick(nowMs = Date.now()): void {
    // Expire stale pairing challenges
    for (const [code, ch] of this.challenges.entries()) {
      if (nowMs > ch.expiresAtMs) {
        this.challenges.delete(code);
      }
    }

    for (const dev of this.devices.values()) {
      let changed = false;

      if (dev.status === 'ONLINE' && !isHeartbeatFresh(dev.lastHeartbeatAt, nowMs)) {
        dev.status = 'OFFLINE';
        dev.errorLogs.unshift({
          id: `err-${nowMs}`,
          timestamp: new Date(nowMs).toISOString(),
          code: 'HEARTBEAT_TIMEOUT',
          severity: 'WARN',
          message: 'ESP32-C3 missed heartbeat window (>12s). Device marked OFFLINE and actuators disabled.',
          module: 'FirebaseCommunication',
        });
        dev.errorLogs = dev.errorLogs.slice(0, 30);
        changed = true;
      }

      for (const cmd of dev.commands) {
        if (
          (cmd.status === 'PENDING' || cmd.status === 'ACCEPTED' || cmd.status === 'EXECUTING') &&
          nowMs > new Date(cmd.expiresAt).getTime()
        ) {
          cmd.status = 'EXPIRED';
          cmd.reason =
            dev.status === 'OFFLINE'
              ? 'Controller went offline before completing acknowledgement.'
              : 'Command acknowledgement timed out before completion.';
          changed = true;
        }
      }

      for (const [replayKey, seenAtMs] of dev.seenAuthNonces.entries()) {
        if (nowMs - seenAtMs > DEVICE_TIMESTAMP_SKEW_MS * 2) {
          dev.seenAuthNonces.delete(replayKey);
        }
      }

      if (changed) {
        this.broadcastToOwner(dev.ownerUid);
      }
    }
  }

  private toSnapshot(dev: StoredDeviceRecord): HardwareDeviceSnapshot {
    const effectiveStatus: HardwareDeviceStatus =
      dev.status === 'ONLINE' && !isHeartbeatFresh(dev.lastHeartbeatAt)
        ? 'OFFLINE'
        : dev.status;

    const safety = evaluateSafetyInterlocks({
      status: effectiveStatus,
      lastHeartbeatAt: dev.lastHeartbeatAt,
      eStopEngaged: dev.eStopEngaged,
      actuatorVerified: dev.actuatorVerified,
      sensors: dev.sensors,
      commands: dev.commands,
    });

    return {
      deviceId: dev.deviceId,
      deviceName: dev.deviceName,
      ownerUid: dev.ownerUid,
      machineId: dev.machineId,
      status: effectiveStatus,
      firmwareVersion: dev.firmwareVersion,
      actuatorVerified: dev.actuatorVerified,
      wifiRssiDbm: dev.wifiRssiDbm,
      lastHeartbeatAt: dev.lastHeartbeatAt,
      pairedAt: dev.pairedAt,
      eStopEngaged: dev.eStopEngaged,
      safetyLockReason: dev.safetyLockReason,
      currentPin: dev.currentPin,
      requestedPin: dev.requestedPin,
      pins: dev.pins,
      sensors: dev.sensors,
      safety,
      recentCommands: dev.commands.slice(0, 15),
      errorLogs: dev.errorLogs.slice(0, 20),
      lastConfirmedOperation: dev.lastConfirmedOperation,
    };
  }

  subscribeOwnerSse(ownerUid: string, res: Response): () => void {
    let clients = this.sseClients.get(ownerUid);
    if (!clients) {
      clients = new Set();
      this.sseClients.set(ownerUid, clients);
    }
    clients.add(res);

    return () => {
      const set = this.sseClients.get(ownerUid);
      if (set) {
        set.delete(res);
        if (set.size === 0) {
          this.sseClients.delete(ownerUid);
        }
      }
    };
  }

  private broadcastToOwner(ownerUid: string): void {
    const clients = this.sseClients.get(ownerUid);
    if (!clients || clients.size === 0) return;

    const payload = JSON.stringify({
      type: 'devices_snapshot',
      devices: this.listDevicesForUserSync(ownerUid),
      serverTime: new Date().toISOString(),
    });
    for (const res of clients) {
      res.write(`data: ${payload}\n\n`);
    }
  }

  private serializeDeviceForStore(dev: StoredDeviceRecord): PersistedDeviceRecord {
    return {
      deviceId: dev.deviceId,
      deviceName: dev.deviceName,
      ownerUid: dev.ownerUid,
      machineId: dev.machineId,
      deviceSecretHash: dev.deviceSecretHash,
      encryptedSecretRuntime: encryptDeviceSecretForStore(dev.deviceSecretRuntime),
      status: dev.status,
      firmwareVersion: dev.firmwareVersion,
      actuatorVerified: dev.actuatorVerified,
      wifiRssiDbm: dev.wifiRssiDbm,
      lastHeartbeatAt: dev.lastHeartbeatAt,
      pairedAt: dev.pairedAt,
      eStopEngaged: dev.eStopEngaged,
      softwareEstopLatched: dev.softwareEstopLatched,
      safetyLockReason: dev.safetyLockReason,
      currentPin: dev.currentPin,
      requestedPin: dev.requestedPin,
      pins: dev.pins,
      sensors: dev.sensors,
      commands: dev.commands.slice(0, 40),
      seenRequestIds: Array.from(dev.seenRequestIds).slice(-100),
      seenAuthNonces: Array.from(dev.seenAuthNonces.entries()).slice(-120),
      errorLogs: dev.errorLogs.slice(0, 30),
      lastConfirmedOperation: dev.lastConfirmedOperation,
    };
  }

  private deserializeDeviceFromStore(raw: PersistedDeviceRecord): StoredDeviceRecord {
    return {
      deviceId: raw.deviceId,
      deviceName: raw.deviceName,
      ownerUid: raw.ownerUid,
      machineId: raw.machineId,
      deviceSecretHash: raw.deviceSecretHash,
      deviceSecretRuntime: decryptDeviceSecretFromStore(raw.encryptedSecretRuntime),
      status: raw.status,
      firmwareVersion: raw.firmwareVersion,
      actuatorVerified: raw.actuatorVerified,
      wifiRssiDbm: raw.wifiRssiDbm,
      lastHeartbeatAt: raw.lastHeartbeatAt,
      pairedAt: raw.pairedAt,
      eStopEngaged: raw.eStopEngaged,
      softwareEstopLatched: raw.softwareEstopLatched,
      safetyLockReason: raw.safetyLockReason,
      currentPin: raw.currentPin,
      requestedPin: raw.requestedPin,
      pins: raw.pins ?? createDefaultPins(),
      sensors: raw.sensors ?? createDefaultSensors(),
      commands: Array.isArray(raw.commands) ? raw.commands : [],
      seenRequestIds: new Set(Array.isArray(raw.seenRequestIds) ? raw.seenRequestIds : []),
      seenAuthNonces: new Map(Array.isArray(raw.seenAuthNonces) ? raw.seenAuthNonces : []),
      errorLogs: Array.isArray(raw.errorLogs) ? raw.errorLogs : [],
      lastConfirmedOperation: raw.lastConfirmedOperation ?? null,
    };
  }

  async persistDeviceRecord(deviceId: string): Promise<void> {
    if (!this.persistence) return;
    const dev = this.devices.get(deviceId);
    if (!dev) return;
    await this.persistence.setJson(`device/${deviceId}`, this.serializeDeviceForStore(dev));
    const userKey = `user-devices/${dev.ownerUid}`;
    const existingList = (await this.persistence.getJson<string[]>(userKey)) ?? [];
    if (!existingList.includes(deviceId)) {
      await this.persistence.setJson(userKey, [...existingList, deviceId]);
    }
  }

  async hydrateDeviceFromSharedStore(deviceId: string): Promise<StoredDeviceRecord | null> {
    if (!this.persistence) {
      return this.devices.get(deviceId) ?? null;
    }
    const stored = await this.persistence.getJson<PersistedDeviceRecord>(`device/${deviceId}`);
    if (!stored || !stored.deviceId) {
      return this.devices.get(deviceId) ?? null;
    }
    const record = this.deserializeDeviceFromStore(stored);
    this.devices.set(deviceId, record);
    return record;
  }

  async hydrateUserDevicesFromSharedStore(uid: string): Promise<void> {
    if (!this.persistence) return;
    const deviceIds = await this.persistence.getJson<string[]>(`user-devices/${uid}`);
    if (!Array.isArray(deviceIds)) return;

    const validIds = new Set<string>(deviceIds);
    for (const [existingId, existingDev] of this.devices.entries()) {
      if (existingDev.ownerUid === uid && !validIds.has(existingId)) {
        this.devices.delete(existingId);
      }
    }

    await Promise.all(
      deviceIds.map(async (id) => {
        if (!id) return;
        const stored = await this.persistence!.getJson<PersistedDeviceRecord>(`device/${id}`);
        if (stored && stored.ownerUid === uid) {
          this.devices.set(id, this.deserializeDeviceFromStore(stored));
        }
      })
    );
  }

  async hydrateUserDevicesFromFirestore(uid: string, idToken: string): Promise<void> {
    await this.hydrateUserDevicesFromSharedStore(uid);
    if (this.hydratedUsers.has(uid)) return;
    try {
      const docs = await listFirestoreCollectionAsUser<Record<string, unknown>>(
        `users/${uid}/devices`,
        idToken,
        25
      );
      for (const d of docs) {
        const deviceId = typeof d.deviceId === 'string' ? d.deviceId : '';
        if (!deviceId || this.devices.has(deviceId)) continue;
        this.devices.set(deviceId, {
          deviceId,
          deviceName: typeof d.deviceName === 'string' ? d.deviceName : `SmartGym ${deviceId}`,
          ownerUid: uid,
          machineId: typeof d.machineId === 'string' ? d.machineId : 'lat-pulldown',
          deviceSecretHash: typeof d.deviceSecretHash === 'string' ? d.deviceSecretHash : '',
          deviceSecretRuntime: '',
          status: 'OFFLINE',
          firmwareVersion: typeof d.firmwareVersion === 'string' ? d.firmwareVersion : 'unreported',
          actuatorVerified: false,
          wifiRssiDbm: null,
          lastHeartbeatAt: null,
          pairedAt: typeof d.pairedAt === 'string' ? d.pairedAt : new Date().toISOString(),
          eStopEngaged: false,
          softwareEstopLatched: false,
          safetyLockReason: null,
          currentPin: null,
          requestedPin: null,
          pins: createDefaultPins(),
          sensors: createDefaultSensors(),
          commands: [],
          seenRequestIds: new Set(),
          seenAuthNonces: new Map(),
          errorLogs: [],
          lastConfirmedOperation:
            typeof d.lastConfirmedOperation === 'string' ? d.lastConfirmedOperation : null,
        });
      }
      this.hydratedUsers.add(uid);
    } catch {
      // Do not block hardware routes if user profile/devices collection does not exist yet
    }
  }

  listDevicesForUserSync(ownerUid: string): HardwareDeviceSnapshot[] {
    return Array.from(this.devices.values())
      .filter((d) => d.ownerUid === ownerUid)
      .sort((a, b) => new Date(b.pairedAt).getTime() - new Date(a.pairedAt).getTime())
      .map((d) => this.toSnapshot(d));
  }

  initPairingChallenge(params: {
    ownerUid: string;
    machineId: string;
    deviceName: string;
  }): {
    pairingCode: string;
    machineId: string;
    deviceName: string;
    expiresAt: string;
  } {
    if (!MACHINE_CATALOGUE_BOUNDS[params.machineId]) {
      throw new Error(`Invalid machineId "${params.machineId}".`);
    }
    const cleanName = params.deviceName.trim().slice(0, 48) || `ESP32-C3 (${params.machineId})`;
    const nowMs = Date.now();
    const pairingCode = generatePairingCode();

    this.challenges.set(pairingCode, {
      pairingCode,
      ownerUid: params.ownerUid,
      machineId: params.machineId,
      deviceName: cleanName,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + PAIRING_TTL_MS,
      claimed: false,
    });

    return {
      pairingCode,
      machineId: params.machineId,
      deviceName: cleanName,
      expiresAt: new Date(nowMs + PAIRING_TTL_MS).toISOString(),
    };
  }

  async initPairingChallengePersistent(params: {
    ownerUid: string;
    machineId: string;
    deviceName: string;
  }): Promise<{
    pairingCode: string;
    machineId: string;
    deviceName: string;
    expiresAt: string;
  }> {
    const result = this.initPairingChallenge(params);
    if (this.persistence) {
      const challenge = this.challenges.get(result.pairingCode);
      if (challenge) {
        await this.persistence.setJson(
          `challenge/${result.pairingCode}`,
          challenge as PersistedPairingChallenge
        );
      }
    }
    return result;
  }

  async verifyAndCompletePairing(params: {
    ownerUid: string;
    idToken: string;
    pairingCode: string;
    deviceId: string;
    firmwareVersion?: string;
    deviceName?: string;
  }): Promise<{
    device: HardwareDeviceSnapshot;
    deviceSecret: string;
  }> {
    const code = params.pairingCode.trim().toUpperCase();
    let challenge = this.challenges.get(code);
    if (!challenge && this.persistence) {
      const fromStore = await this.persistence.getJson<PersistedPairingChallenge>(
        `challenge/${code}`
      );
      if (fromStore) {
        challenge = fromStore;
        this.challenges.set(code, fromStore);
      }
    }
    if (!challenge) {
      throw new Error('Pairing code not found. Generate a fresh pairing code.');
    }
    if (challenge.ownerUid !== params.ownerUid) {
      throw new Error('Pairing code belongs to a different SmartGym user.');
    }
    if (challenge.claimed || Date.now() > challenge.expiresAtMs) {
      this.challenges.delete(code);
      if (this.persistence) {
        await this.persistence.deleteKey(`challenge/${code}`);
      }
      throw new Error('Pairing code has expired or already been used.');
    }

    const cleanDeviceId = params.deviceId.trim();
    if (!/^[a-zA-Z0-9_\-]{4,64}$/.test(cleanDeviceId)) {
      throw new Error(
        'Device ID must be 4–64 characters containing only letters, numbers, "-" or "_".'
      );
    }

    if (this.persistence) {
      await this.hydrateDeviceFromSharedStore(cleanDeviceId);
    }

    const existing = this.devices.get(cleanDeviceId);
    if (existing && existing.ownerUid !== params.ownerUid) {
      throw new Error('This ESP32-C3 device ID is currently paired to another account.');
    }

    challenge.claimed = true;
    this.challenges.delete(code);
    if (this.persistence) {
      await this.persistence.deleteKey(`challenge/${code}`);
    }

    const deviceSecret = generateDeviceSecret();
    const nowIso = new Date().toISOString();
    const record: StoredDeviceRecord = {
      deviceId: cleanDeviceId,
      deviceName:
        (params.deviceName?.trim().slice(0, 48) || challenge.deviceName),
      ownerUid: params.ownerUid,
      machineId: challenge.machineId,
      deviceSecretHash: hashSecret(deviceSecret),
      deviceSecretRuntime: deviceSecret,
      status: 'OFFLINE',
      firmwareVersion: params.firmwareVersion?.trim().slice(0, 32) || 'awaiting-heartbeat',
      actuatorVerified: false,
      wifiRssiDbm: null,
      lastHeartbeatAt: null,
      pairedAt: nowIso,
      eStopEngaged: false,
      softwareEstopLatched: false,
      safetyLockReason: null,
      currentPin: null,
      requestedPin: null,
      pins: createDefaultPins(),
      sensors: createDefaultSensors(),
      commands: [],
      seenRequestIds: new Set(),
      seenAuthNonces: new Map(),
      errorLogs: [],
      lastConfirmedOperation: null,
    };

    this.devices.set(cleanDeviceId, record);
    this.hydratedUsers.add(params.ownerUid);
    await this.persistDeviceRecord(cleanDeviceId);

    // Persist metadata in user-isolated Firestore doc (never store plaintext secret!)
    try {
      await upsertFirestoreDocAsUser(
        `users/${params.ownerUid}/devices/${cleanDeviceId}`,
        {
          deviceId: record.deviceId,
          uid: params.ownerUid,
          deviceName: record.deviceName,
          machineId: record.machineId,
          deviceSecretHash: record.deviceSecretHash,
          firmwareVersion: record.firmwareVersion,
          pairedAt: record.pairedAt,
          lastConfirmedOperation: null,
        },
        params.idToken,
        ['updatedAt']
      );
    } catch {
      // Runtime pairing stays valid even if Firestore write fails (e.g. offline test)
    }

    this.broadcastToOwner(params.ownerUid);
    return {
      device: this.toSnapshot(record),
      deviceSecret,
    };
  }

  getOwnedDeviceOrThrow(deviceId: string, ownerUid: string): StoredDeviceRecord {
    const dev = this.devices.get(deviceId);
    if (!dev) {
      const err = new Error('ESP32-C3 device is not paired.');
      (err as Error & { statusCode?: number }).statusCode = 404;
      throw err;
    }
    if (dev.ownerUid !== ownerUid) {
      const err = new Error('Forbidden: you do not own this SmartGym controller.');
      (err as Error & { statusCode?: number }).statusCode = 403;
      throw err;
    }
    return dev;
  }

  async unpairDevice(params: {
    deviceId: string;
    ownerUid: string;
    idToken: string;
  }): Promise<void> {
    this.getOwnedDeviceOrThrow(params.deviceId, params.ownerUid);
    this.devices.delete(params.deviceId);
    if (this.persistence) {
      await this.persistence.deleteKey(`device/${params.deviceId}`);
      const userKey = `user-devices/${params.ownerUid}`;
      const existingList = (await this.persistence.getJson<string[]>(userKey)) ?? [];
      await this.persistence.setJson(
        userKey,
        existingList.filter((id) => id !== params.deviceId)
      );
    }
    try {
      await deleteFirestoreDocAsUser(
        `users/${params.ownerUid}/devices/${params.deviceId}`,
        params.idToken
      );
    } catch {
      // Ignore if doc did not exist in Firestore
    }
    this.broadcastToOwner(params.ownerUid);
  }

  markDeviceConnecting(deviceId: string, ownerUid: string): HardwareDeviceSnapshot {
    const dev = this.getOwnedDeviceOrThrow(deviceId, ownerUid);
    if (dev.status === 'OFFLINE') {
      dev.status = 'CONNECTING';
      this.broadcastToOwner(ownerUid);
    }
    return this.toSnapshot(dev);
  }

  disconnectDeviceByUser(deviceId: string, ownerUid: string): HardwareDeviceSnapshot {
    const dev = this.getOwnedDeviceOrThrow(deviceId, ownerUid);
    dev.status = 'OFFLINE';
    for (const cmd of dev.commands) {
      if (cmd.status === 'PENDING' || cmd.status === 'ACCEPTED' || cmd.status === 'EXECUTING') {
        cmd.status = 'REJECTED';
        cmd.reason = 'Disconnected by user command; motor output aborted.';
      }
    }
    this.broadcastToOwner(ownerUid);
    return this.toSnapshot(dev);
  }

  triggerSoftwareEmergencyStop(
    deviceId: string,
    ownerUid: string,
    reason?: string
  ): HardwareDeviceSnapshot {
    const dev = this.getOwnedDeviceOrThrow(deviceId, ownerUid);
    dev.eStopEngaged = true;
    dev.softwareEstopLatched = true;
    dev.status = 'SAFETY_LOCKED';
    dev.safetyLockReason = reason?.trim() || 'Software E-Stop lock triggered by user.';
    for (const cmd of dev.commands) {
      if (cmd.status === 'PENDING' || cmd.status === 'ACCEPTED' || cmd.status === 'EXECUTING') {
        cmd.status = 'REJECTED';
        cmd.reason = 'Aborted immediately due to Emergency Stop.';
      }
    }
    dev.errorLogs.unshift({
      id: `estop-${Date.now()}`,
      timestamp: new Date().toISOString(),
      code: 'ESTOP_USER_LOCK',
      severity: 'CRITICAL',
      message: dev.safetyLockReason,
      module: 'EmergencyStop',
    });
    this.broadcastToOwner(ownerUid);
    return this.toSnapshot(dev);
  }

  enqueuePinCommand(params: {
    deviceId: string;
    ownerUid: string;
    requestId: string;
    pinNumber: 1 | 2 | 3 | 4;
    weightKg: number;
    targetReps: number;
  }): { command: PinCommandRecord; duplicate: boolean } {
    const dev = this.getOwnedDeviceOrThrow(params.deviceId, params.ownerUid);

    if (dev.seenRequestIds.has(params.requestId)) {
      const existing = dev.commands.find((c) => c.requestId === params.requestId);
      if (existing) {
        return { command: existing, duplicate: true };
      }
    }

    const validation = validateMachinePinTarget({
      machineId: dev.machineId,
      pinNumber: params.pinNumber,
      weightKg: params.weightKg,
      targetReps: params.targetReps,
    });
    if (!validation.valid) {
      const err = new Error(validation.error || 'Invalid pin command parameters.');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }

    const safety = evaluateSafetyInterlocks({
      status: dev.status,
      lastHeartbeatAt: dev.lastHeartbeatAt,
      eStopEngaged: dev.eStopEngaged,
      actuatorVerified: dev.actuatorVerified,
      sensors: dev.sensors,
      commands: dev.commands,
    });
    if (!safety.safeToActuate) {
      const err = new Error(`Safety interlock blocked actuation: ${safety.blockingReasons[0]}`);
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }

    const nowMs = Date.now();
    const cmd: PinCommandRecord = {
      commandId: `cmd-${nowMs}-${crypto.randomBytes(3).toString('hex')}`,
      requestId: params.requestId,
      deviceId: dev.deviceId,
      ownerUid: dev.ownerUid,
      machineId: dev.machineId,
      pinNumber: params.pinNumber,
      requestedWeightKg: params.weightKg,
      targetReps: params.targetReps,
      status: 'PENDING',
      requestedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + COMMAND_TTL_MS).toISOString(),
      acceptedAt: null,
      executingAt: null,
      completedAt: null,
      verifiedPositionPin: null,
      verifiedWeightKg: null,
      reason: null,
    };

    dev.seenRequestIds.add(params.requestId);
    dev.requestedPin = params.pinNumber;
    dev.pins[params.pinNumber - 1] = {
      ...dev.pins[params.pinNumber - 1],
      requestedWeightKg: params.weightKg,
    };
    dev.commands.unshift(cmd);
    dev.commands = dev.commands.slice(0, 40);

    this.broadcastToOwner(dev.ownerUid);
    return { command: cmd, duplicate: false };
  }

  authenticateDeviceRequest(params: {
    deviceId: string;
    timestamp: string;
    signature: string;
    rawBody: string;
    nonce?: string;
    nowMs?: number;
  }): StoredDeviceRecord {
    const dev = this.devices.get(params.deviceId);
    if (!dev || !dev.deviceSecretRuntime) {
      const err = new Error('Unknown or unpaired ESP32-C3 device.');
      (err as Error & { statusCode?: number }).statusCode = 401;
      throw err;
    }

    const nowMs = params.nowMs ?? Date.now();
    const hmac = verifyDeviceHmac({
      secret: dev.deviceSecretRuntime,
      timestamp: params.timestamp,
      rawBody: params.rawBody,
      providedHex: params.signature,
      nowMs,
    });
    if (!hmac.valid) {
      const err = new Error(hmac.error || 'Device authentication failed.');
      (err as Error & { statusCode?: number }).statusCode = 401;
      throw err;
    }

    for (const [k, seenAtMs] of dev.seenAuthNonces.entries()) {
      if (nowMs - seenAtMs > DEVICE_TIMESTAMP_SKEW_MS * 2) {
        dev.seenAuthNonces.delete(k);
      }
    }

    const cleanNonce = params.nonce?.trim() ?? '';
    const replayKey = cleanNonce
      ? `n:${cleanNonce}`
      : `s:${params.timestamp.trim()}.${params.signature.trim().toLowerCase()}`;

    if (dev.seenAuthNonces.has(replayKey)) {
      const err = new Error('Replay detected: signed device request or nonce already used.');
      (err as Error & { statusCode?: number }).statusCode = 401;
      throw err;
    }
    dev.seenAuthNonces.set(replayKey, nowMs);

    return dev;
  }

  isSharedPersistenceEnabled(): boolean {
    return Boolean(this.persistence);
  }

  async authenticateDeviceRequestPersistent(params: {
    deviceId: string;
    timestamp: string;
    signature: string;
    rawBody: string;
    nonce?: string;
    nowMs?: number;
  }): Promise<StoredDeviceRecord> {
    if (this.persistence) {
      await this.hydrateDeviceFromSharedStore(params.deviceId);
    }
    return this.authenticateDeviceRequest(params);
  }

  handleDeviceHeartbeat(params: {
    device: StoredDeviceRecord;
    firmwareVersion?: string;
    wifiRssiDbm?: number;
    actuatorVerified?: boolean;
    eStopEngaged?: boolean;
    safetyLockReason?: string | null;
  }): HardwareDeviceSnapshot {
    const dev = params.device;
    const nowIso = new Date().toISOString();
    dev.lastHeartbeatAt = nowIso;
    if (params.firmwareVersion) {
      dev.firmwareVersion = params.firmwareVersion.slice(0, 32);
    }
    if (typeof params.wifiRssiDbm === 'number') {
      dev.wifiRssiDbm = params.wifiRssiDbm;
    }
    const isSimFirmware = dev.firmwareVersion.toLowerCase().includes('wokwi-sim');
    if (typeof params.actuatorVerified === 'boolean') {
      dev.actuatorVerified = isSimFirmware ? false : params.actuatorVerified;
    } else if (isSimFirmware) {
      dev.actuatorVerified = false;
    }
    if (isSimFirmware) {
      dev.sensors.simulated = true;
      dev.sensors.telemetrySource = 'WOKWI_SIMULATION';
    }
    if (dev.softwareEstopLatched) {
      dev.eStopEngaged = true;
      dev.status = 'SAFETY_LOCKED';
      this.broadcastToOwner(dev.ownerUid);
      return this.toSnapshot(dev);
    }

    if (typeof params.eStopEngaged === 'boolean') {
      dev.eStopEngaged = params.eStopEngaged;
    }
    if (params.eStopEngaged) {
      dev.status = 'SAFETY_LOCKED';
      dev.safetyLockReason =
        params.safetyLockReason?.trim() || 'Physical E-Stop switch engaged on machine chassis.';
    } else if (dev.status !== 'ERROR') {
      dev.status = 'ONLINE';
      if (!dev.eStopEngaged) {
        dev.safetyLockReason = null;
      }
    }

    this.broadcastToOwner(dev.ownerUid);
    return this.toSnapshot(dev);
  }

  handleDeviceTelemetry(params: {
    device: StoredDeviceRecord;
    simulated?: boolean;
    telemetrySource?: 'HARDWARE' | 'WOKWI_SIMULATION';
    mpu6050?: Partial<{
      status: SensorHealthState;
      accelMagnitudeG: number;
      motionDetected: boolean;
      repPhase: 'IDLE' | 'CONCENTRIC' | 'ECCENTRIC' | 'FAULT';
      repCount: number;
    }>;
    tof?: Partial<{
      status: SensorHealthState;
      distanceMm: number | null;
      baselineRestMm: number | null;
      stackAtRest: boolean;
      loadDetected: boolean;
    }>;
    positionFeedback?: Partial<{
      mode: PositionFeedbackMode;
      status: SensorHealthState;
      calibrated: boolean;
      activePin: 1 | 2 | 3 | 4 | null;
      motorCurrentMa: number;
      motorTempC: number | null;
    }>;
  }): HardwareDeviceSnapshot {
    const dev = params.device;
    const nowIso = new Date().toISOString();
    dev.lastHeartbeatAt = nowIso;
    if (dev.status === 'OFFLINE' || dev.status === 'CONNECTING') {
      dev.status = dev.eStopEngaged ? 'SAFETY_LOCKED' : 'ONLINE';
    }

    const isSimulated = Boolean(
      params.simulated ||
        params.telemetrySource === 'WOKWI_SIMULATION' ||
        dev.firmwareVersion.toLowerCase().includes('wokwi-sim')
    );
    dev.sensors.simulated = isSimulated;
    dev.sensors.telemetrySource = isSimulated ? 'WOKWI_SIMULATION' : 'HARDWARE';

    if (params.mpu6050) {
      dev.sensors.mpu6050 = {
        ...dev.sensors.mpu6050,
        ...params.mpu6050,
        lastSampleAt: nowIso,
      };
    }
    if (params.tof) {
      dev.sensors.tof = {
        ...dev.sensors.tof,
        ...params.tof,
        lastSampleAt: nowIso,
      };
    }
    if (params.positionFeedback) {
      dev.sensors.positionFeedback = {
        ...dev.sensors.positionFeedback,
        ...params.positionFeedback,
        lastSampleAt: nowIso,
      };
      if (params.positionFeedback.activePin !== undefined) {
        dev.currentPin = params.positionFeedback.activePin;
      }
    }

    this.broadcastToOwner(dev.ownerUid);
    return this.toSnapshot(dev);
  }

  pollPendingCommands(device: StoredDeviceRecord): PinCommandRecord[] {
    device.lastHeartbeatAt = new Date().toISOString();
    const nowMs = Date.now();
    return device.commands.filter(
      (c) => c.status === 'PENDING' && nowMs <= new Date(c.expiresAt).getTime()
    );
  }

  handleDeviceAck(params: {
    device: StoredDeviceRecord;
    commandId: string;
    status: CommandStatus;
    verifiedPin?: 1 | 2 | 3 | 4 | null;
    verifiedWeightKg?: number | null;
    reason?: string | null;
    nowMs?: number;
  }): PinCommandRecord {
    const dev = params.device;
    const cmd = dev.commands.find((c) => c.commandId === params.commandId);
    if (!cmd) {
      const err = new Error(`Command "${params.commandId}" not found.`);
      (err as Error & { statusCode?: number }).statusCode = 404;
      throw err;
    }

    const nowMs = params.nowMs ?? Date.now();
    if (
      (cmd.status === 'PENDING' || cmd.status === 'ACCEPTED' || cmd.status === 'EXECUTING') &&
      nowMs > new Date(cmd.expiresAt).getTime()
    ) {
      cmd.status = 'EXPIRED';
      cmd.reason = 'Command acknowledgement window expired.';
      this.broadcastToOwner(dev.ownerUid);
      const err = new Error(`Command "${params.commandId}" has expired and can no longer be acknowledged.`);
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }

    if (!isValidCommandTransition(cmd.status, params.status)) {
      const err = new Error(
        `Invalid command transition from ${cmd.status} to ${params.status}.`
      );
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }

    const nowIso = new Date(nowMs).toISOString();
    cmd.status = params.status;
    if (params.reason) cmd.reason = params.reason.slice(0, 240);

    if (params.status === 'ACCEPTED') cmd.acceptedAt = nowIso;
    if (params.status === 'EXECUTING') cmd.executingAt = nowIso;

    if (params.status === 'COMPLETED') {
      cmd.completedAt = nowIso;
      const verifiedPin = params.verifiedPin ?? cmd.pinNumber;
      const verifiedWeight = params.verifiedWeightKg ?? cmd.requestedWeightKg;
      cmd.verifiedPositionPin = verifiedPin;
      cmd.verifiedWeightKg = verifiedWeight;
      dev.currentPin = verifiedPin;
      dev.pins = dev.pins.map((p) =>
        p.pinNumber === verifiedPin
          ? {
              ...p,
              engaged: true,
              verifiedWeightKg: verifiedWeight,
              lastVerifiedAt: nowIso,
            }
          : { ...p, engaged: false }
      ) as [PinPositionState, PinPositionState, PinPositionState, PinPositionState];
      dev.lastConfirmedOperation = `Pin ${verifiedPin} verified at ${verifiedWeight} kg`;
    }

    if (params.status === 'FAILED' || params.status === 'REJECTED') {
      dev.errorLogs.unshift({
        id: `ack-${Date.now()}`,
        timestamp: nowIso,
        code: `CMD_${params.status}`,
        severity: params.status === 'FAILED' ? 'ERROR' : 'WARN',
        message: cmd.reason || `Command ${cmd.commandId} ${params.status.toLowerCase()}.`,
        module: 'CommandProcessor',
      });
      dev.errorLogs = dev.errorLogs.slice(0, 30);
    }

    this.broadcastToOwner(dev.ownerUid);
    return cmd;
  }

  recordDeviceError(params: {
    device: StoredDeviceRecord;
    code: string;
    severity: 'WARN' | 'ERROR' | 'CRITICAL';
    message: string;
    module: string;
    lockSafety?: boolean;
  }): HardwareDeviceSnapshot {
    const dev = params.device;
    const nowIso = new Date().toISOString();
    dev.errorLogs.unshift({
      id: `err-${Date.now()}`,
      timestamp: nowIso,
      code: params.code.slice(0, 40),
      severity: params.severity,
      message: params.message.slice(0, 240),
      module: params.module.slice(0, 40),
    });
    dev.errorLogs = dev.errorLogs.slice(0, 30);

    if (params.lockSafety) {
      dev.status = 'SAFETY_LOCKED';
      dev.safetyLockReason = params.message.slice(0, 200);
    } else if (params.severity === 'CRITICAL') {
      dev.status = 'ERROR';
    }

    this.broadcastToOwner(dev.ownerUid);
    return this.toSnapshot(dev);
  }
}

export const hardwareRegistry = new HardwareDeviceRegistry(
  createNetlifyHardwarePersistenceAdapter()
);
