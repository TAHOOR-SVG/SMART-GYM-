import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultSensors,
  evaluateSafetyInterlocks,
  isValidCommandTransition,
  signDevicePayload,
  validateMachinePinTarget,
  verifyDeviceHmac,
  type DeviceSensorSnapshot,
} from './deviceProtocol.ts';
import { HardwareDeviceRegistry } from './deviceRegistry.ts';
import {
  decryptDeviceSecretFromStore,
  encryptDeviceSecretForStore,
  type HardwarePersistenceAdapter,
} from './deviceStateStore.ts';

function buildHealthySensors(): DeviceSensorSnapshot {
  const nowIso = new Date().toISOString();
  return {
    mpu6050: {
      status: 'HEALTHY',
      accelMagnitudeG: 1.0,
      motionDetected: false,
      repPhase: 'IDLE',
      repCount: 0,
      lastSampleAt: nowIso,
    },
    tof: {
      status: 'HEALTHY',
      distanceMm: 420,
      baselineRestMm: 420,
      stackAtRest: true,
      loadDetected: false,
      lastSampleAt: nowIso,
    },
    positionFeedback: {
      mode: 'limit_switches',
      status: 'HEALTHY',
      calibrated: true,
      activePin: 1,
      motorCurrentMa: 25,
      motorTempC: 31,
      lastSampleAt: nowIso,
    },
  };
}

test('evaluateSafetyInterlocks passes only when all 8 safety gates succeed', () => {
  const nowMs = Date.now();
  const result = evaluateSafetyInterlocks({
    status: 'ONLINE',
    lastHeartbeatAt: new Date(nowMs - 2000).toISOString(),
    eStopEngaged: false,
    actuatorVerified: true,
    sensors: buildHealthySensors(),
    commands: [],
    nowMs,
  });

  assert.equal(result.safeToActuate, true);
  assert.equal(result.blockingReasons.length, 0);
});

test('evaluateSafetyInterlocks blocks actuation if actuator pins are unverified or stack is under tension', () => {
  const nowMs = Date.now();
  const sensors = buildHealthySensors();
  sensors.tof.stackAtRest = false;
  sensors.tof.loadDetected = true;

  const result = evaluateSafetyInterlocks({
    status: 'ONLINE',
    lastHeartbeatAt: new Date(nowMs - 1000).toISOString(),
    eStopEngaged: false,
    actuatorVerified: false,
    sensors,
    commands: [],
    nowMs,
  });

  assert.equal(result.safeToActuate, false);
  assert.equal(result.checks.actuatorPinsVerified, false);
  assert.equal(result.checks.weightStackAtRest, false);
  assert.equal(result.checks.noActiveCableTension, false);
  assert.ok(result.blockingReasons.length >= 3);
});

test('evaluateSafetyInterlocks blocks stale heartbeat or engaged E-Stop', () => {
  const nowMs = Date.now();
  const result = evaluateSafetyInterlocks({
    status: 'ONLINE',
    lastHeartbeatAt: new Date(nowMs - 20_000).toISOString(),
    eStopEngaged: true,
    actuatorVerified: true,
    sensors: createDefaultSensors(),
    commands: [],
    nowMs,
  });

  assert.equal(result.safeToActuate, false);
  assert.equal(result.checks.deviceOnlineAndFresh, false);
  assert.equal(result.checks.eStopReleased, false);
});

test('validateMachinePinTarget enforces machine resistance catalogue bounds', () => {
  assert.equal(
    validateMachinePinTarget({
      machineId: 'lat-pulldown',
      pinNumber: 2,
      weightKg: 35,
      targetReps: 10,
    }).valid,
    true
  );

  assert.equal(
    validateMachinePinTarget({
      machineId: 'lat-pulldown',
      pinNumber: 2,
      weightKg: 999,
      targetReps: 10,
    }).valid,
    false
  );

  assert.equal(
    validateMachinePinTarget({
      machineId: 'unknown-machine',
      pinNumber: 1,
      weightKg: 20,
      targetReps: 8,
    }).valid,
    false
  );
});

test('isValidCommandTransition locks terminal states COMPLETED/REJECTED/FAILED/EXPIRED', () => {
  assert.equal(isValidCommandTransition('PENDING', 'ACCEPTED'), true);
  assert.equal(isValidCommandTransition('ACCEPTED', 'EXECUTING'), true);
  assert.equal(isValidCommandTransition('EXECUTING', 'COMPLETED'), true);
  assert.equal(isValidCommandTransition('COMPLETED', 'FAILED'), false);
  assert.equal(isValidCommandTransition('EXPIRED', 'EXECUTING'), false);
});

test('HMAC-SHA256 device authentication verifies authentic signed requests and rejects tampering', () => {
  const secret = 'sgdev_test_secret_123456';
  const nowMs = Date.now();
  const ts = String(nowMs);
  const body = JSON.stringify({ firmwareVersion: '0.4.0' });
  const sig = signDevicePayload(secret, ts, body);

  assert.equal(
    verifyDeviceHmac({ secret, timestamp: ts, rawBody: body, providedHex: sig, nowMs }).valid,
    true
  );

  // Tampered body fails
  assert.equal(
    verifyDeviceHmac({
      secret,
      timestamp: ts,
      rawBody: '{"firmwareVersion":"9.9.9"}',
      providedHex: sig,
      nowMs,
    }).valid,
    false
  );

  // Expired timestamp fails replay window
  assert.equal(
    verifyDeviceHmac({
      secret,
      timestamp: String(nowMs - 300_000),
      rawBody: body,
      providedHex: sig,
      nowMs,
    }).valid,
    false
  );
});

test('HardwareDeviceRegistry enforces pairing, ownership isolation, duplicate requestId prevention, and watchdog cutoff', async () => {
  const registry = new HardwareDeviceRegistry();

  const challenge = registry.initPairingChallenge({
    ownerUid: 'user-alpha',
    machineId: 'lat-pulldown',
    deviceName: 'Alpha Lat Rig',
  });

  // Wrong user cannot verify another user's pairing code
  await assert.rejects(
    () =>
      registry.verifyAndCompletePairing({
        ownerUid: 'user-beta',
        idToken: 'fake-token',
        pairingCode: challenge.pairingCode,
        deviceId: 'esp32c3-alpha-01',
      }),
    /different SmartGym user/i
  );

  const paired = await registry.verifyAndCompletePairing({
    ownerUid: 'user-alpha',
    idToken: 'fake-token',
    pairingCode: challenge.pairingCode,
    deviceId: 'esp32c3-alpha-01',
  });
  assert.equal(paired.device.status, 'OFFLINE');
  assert.ok(paired.deviceSecret.startsWith('sgdev_'));

  // Cross-user access throws 403
  assert.throws(
    () => registry.getOwnedDeviceOrThrow('esp32c3-alpha-01', 'user-beta'),
    /Forbidden/i
  );

  // Authenticate device via HMAC and post verified heartbeat + healthy telemetry
  const hbBody = JSON.stringify({ firmwareVersion: '0.4.0', actuatorVerified: true, eStopEngaged: false });
  const ts = String(Date.now());
  const sig = signDevicePayload(paired.deviceSecret, ts, hbBody);
  const devRecord = registry.authenticateDeviceRequest({
    deviceId: 'esp32c3-alpha-01',
    timestamp: ts,
    signature: sig,
    rawBody: hbBody,
  });

  registry.handleDeviceHeartbeat({
    device: devRecord,
    firmwareVersion: '0.4.0',
    wifiRssiDbm: -52,
    actuatorVerified: true,
    eStopEngaged: false,
  });
  const healthy = buildHealthySensors();
  registry.handleDeviceTelemetry({
    device: devRecord,
    mpu6050: healthy.mpu6050,
    tof: healthy.tof,
    positionFeedback: healthy.positionFeedback,
  });

  // Enqueue command and verify duplicate requestId idempotency
  const first = registry.enqueuePinCommand({
    deviceId: 'esp32c3-alpha-01',
    ownerUid: 'user-alpha',
    requestId: 'req-unique-1',
    pinNumber: 2,
    weightKg: 35,
    targetReps: 8,
  });
  assert.equal(first.duplicate, false);
  assert.equal(first.command.status, 'PENDING');

  const second = registry.enqueuePinCommand({
    deviceId: 'esp32c3-alpha-01',
    ownerUid: 'user-alpha',
    requestId: 'req-unique-1',
    pinNumber: 2,
    weightKg: 35,
    targetReps: 8,
  });
  assert.equal(second.duplicate, true);
  assert.equal(second.command.commandId, first.command.commandId);

  // Watchdog marks device OFFLINE & expires command after timeout
  registry.runWatchdogTick(Date.now() + 30_000);
  const afterTimeout = registry.listDevicesForUserSync('user-alpha')[0];
  assert.equal(afterTimeout.status, 'OFFLINE');
  assert.equal(afterTimeout.recentCommands[0].status, 'EXPIRED');
});

test('HardwareDeviceRegistry rejects HMAC replay attempts and expired command ACKs immediately', async () => {
  const registry = new HardwareDeviceRegistry();
  const ch = registry.initPairingChallenge({
    ownerUid: 'user-replay',
    machineId: 'lat-pulldown',
    deviceName: 'Replay Test Rig',
  });
  const paired = await registry.verifyAndCompletePairing({
    ownerUid: 'user-replay',
    idToken: 'fake',
    pairingCode: ch.pairingCode,
    deviceId: 'esp32c3-replay-01',
  });

  const nowMs = Date.now();
  const ts = String(nowMs);
  const hbBody = JSON.stringify({ firmwareVersion: '0.4.0', actuatorVerified: true, eStopEngaged: false });
  const sig = signDevicePayload(paired.deviceSecret, ts, hbBody);

  // First request without nonce succeeds
  const dev = registry.authenticateDeviceRequest({
    deviceId: 'esp32c3-replay-01',
    timestamp: ts,
    signature: sig,
    rawBody: hbBody,
    nowMs,
  });

  // Exact same (timestamp, signature) replay is rejected
  assert.throws(
    () =>
      registry.authenticateDeviceRequest({
        deviceId: 'esp32c3-replay-01',
        timestamp: ts,
        signature: sig,
        rawBody: hbBody,
        nowMs: nowMs + 50,
      }),
    /Replay detected/i
  );

  // With distinct nonces in same ms, first succeeds and duplicate nonce fails
  registry.authenticateDeviceRequest({
    deviceId: 'esp32c3-replay-01',
    timestamp: ts,
    signature: sig,
    rawBody: hbBody,
    nonce: 'nonce-abc-1',
    nowMs,
  });
  assert.throws(
    () =>
      registry.authenticateDeviceRequest({
        deviceId: 'esp32c3-replay-01',
        timestamp: ts,
        signature: sig,
        rawBody: hbBody,
        nonce: 'nonce-abc-1',
        nowMs: nowMs + 10,
      }),
    /Replay detected/i
  );

  // Bring device online + healthy and enqueue command
  registry.handleDeviceHeartbeat({
    device: dev,
    firmwareVersion: '0.4.0',
    actuatorVerified: true,
    eStopEngaged: false,
  });
  const healthy = buildHealthySensors();
  registry.handleDeviceTelemetry({
    device: dev,
    mpu6050: healthy.mpu6050,
    tof: healthy.tof,
    positionFeedback: healthy.positionFeedback,
  });

  const { command } = registry.enqueuePinCommand({
    deviceId: 'esp32c3-replay-01',
    ownerUid: 'user-replay',
    requestId: 'req-expire-immediate',
    pinNumber: 2,
    weightKg: 35,
    targetReps: 8,
  });

  // ACK arriving after expiresAt (even before watchdog tick) is immediately rejected and marked EXPIRED
  const expiredAtMs = new Date(command.expiresAt).getTime() + 500;
  assert.throws(
    () =>
      registry.handleDeviceAck({
        device: dev,
        commandId: command.commandId,
        status: 'ACCEPTED',
        nowMs: expiredAtMs,
      }),
    /expired/i
  );
  assert.equal(command.status, 'EXPIRED');
});

test('HardwareDeviceRegistry blocks actuation for Wokwi simulator (unverified hardware) and preserves software E-Stop lock', async () => {
  const registry = new HardwareDeviceRegistry();
  const ch = registry.initPairingChallenge({
    ownerUid: 'user-wokwi',
    machineId: 'lat-pulldown',
    deviceName: 'Wokwi Virtual ESP32-C3',
  });
  const paired = await registry.verifyAndCompletePairing({
    ownerUid: 'user-wokwi',
    idToken: 'fake',
    pairingCode: ch.pairingCode,
    deviceId: 'esp32c3-wokwi-sim-01',
  });

  const ts = String(Date.now());
  const hbBody = JSON.stringify({
    firmwareVersion: '0.4.0-esp32c3-wokwi-sim',
    wifiRssiDbm: -45,
    actuatorVerified: false,
    eStopEngaged: false,
  });
  const sig = signDevicePayload(paired.deviceSecret, ts, hbBody);
  const dev = registry.authenticateDeviceRequest({
    deviceId: 'esp32c3-wokwi-sim-01',
    timestamp: ts,
    signature: sig,
    rawBody: hbBody,
    nonce: 'wokwi-test-nonce-1',
  });

  const hbSnapshot = registry.handleDeviceHeartbeat({
    device: dev,
    firmwareVersion: '0.4.0-esp32c3-wokwi-sim',
    wifiRssiDbm: -45,
    actuatorVerified: false,
    eStopEngaged: false,
  });
  assert.equal(hbSnapshot.status, 'ONLINE');
  assert.equal(hbSnapshot.actuatorVerified, false);
  assert.equal(hbSnapshot.safety.safeToActuate, false);

  // Even with simulated healthy IMU/ToF, positionFeedback unverified + simulated flag must block commands
  const healthy = buildHealthySensors();
  const telSnapshot = registry.handleDeviceTelemetry({
    device: dev,
    simulated: true,
    telemetrySource: 'WOKWI_SIMULATION',
    mpu6050: healthy.mpu6050,
    tof: healthy.tof,
    positionFeedback: {
      mode: 'unverified',
      status: 'UNVERIFIED',
      calibrated: false,
      activePin: null,
      motorCurrentMa: 0,
    },
  });
  assert.equal(telSnapshot.sensors.simulated, true);
  assert.equal(telSnapshot.sensors.telemetrySource, 'WOKWI_SIMULATION');
  assert.equal(telSnapshot.safety.safeToActuate, false);
  assert.throws(
    () =>
      registry.enqueuePinCommand({
        deviceId: 'esp32c3-wokwi-sim-01',
        ownerUid: 'user-wokwi',
        requestId: 'req-wokwi-blocked-1',
        pinNumber: 1,
        weightKg: 20,
        targetReps: 8,
      }),
    /Safety interlock blocked actuation/i
  );

  // Even if all sensors & actuatorVerified were set true, simulated=true must still block physical actuation
  const simBlocked = evaluateSafetyInterlocks({
    status: 'ONLINE',
    lastHeartbeatAt: new Date().toISOString(),
    eStopEngaged: false,
    actuatorVerified: true,
    sensors: { ...healthy, simulated: true, telemetrySource: 'WOKWI_SIMULATION' },
    commands: [],
  });
  assert.equal(simBlocked.safeToActuate, false);
  assert.ok(simBlocked.blockingReasons.some((r) => /Wokwi virtual simulation/i.test(r)));

  // Engaging user software E-Stop locks controller and survives subsequent heartbeats with eStopEngaged: false
  const locked = registry.triggerSoftwareEmergencyStop(
    'esp32c3-wokwi-sim-01',
    'user-wokwi',
    'Simulated user E-Stop test'
  );
  assert.equal(locked.status, 'SAFETY_LOCKED');
  assert.equal(locked.eStopEngaged, true);

  const afterRoutineHeartbeat = registry.handleDeviceHeartbeat({
    device: dev,
    firmwareVersion: '0.4.0-esp32c3-wokwi-sim',
    actuatorVerified: false,
    eStopEngaged: false,
  });
  assert.equal(afterRoutineHeartbeat.status, 'SAFETY_LOCKED');
  assert.equal(afterRoutineHeartbeat.eStopEngaged, true);
});

test('HardwareDeviceRegistry shares encrypted secrets, online state, and replay protection across serverless instances', async () => {
  const sharedMap = new Map<string, string>();
  const sharedAdapter: HardwarePersistenceAdapter = {
    async getJson<T>(key: string): Promise<T | null> {
      const raw = sharedMap.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    },
    async setJson(key: string, value: unknown): Promise<void> {
      sharedMap.set(key, JSON.stringify(value));
    },
    async deleteKey(key: string): Promise<void> {
      sharedMap.delete(key);
    },
  };

  const encrypted = encryptDeviceSecretForStore('sgdev_roundtrip_secret_987654');
  assert.ok(encrypted && encrypted.includes('.'));
  assert.equal(decryptDeviceSecretFromStore(encrypted), 'sgdev_roundtrip_secret_987654');
  const [ivHex, tagHex, dataHex] = encrypted.split('.');
  const tamperedTag = `${tagHex[0] === '0' ? '1' : '0'}${tagHex.slice(1)}`;
  assert.equal(decryptDeviceSecretFromStore(`${ivHex}.${tamperedTag}.${dataHex}`), '');

  const containerA = new HardwareDeviceRegistry(sharedAdapter);
  const containerB = new HardwareDeviceRegistry(sharedAdapter);

  // Pairing init on Container A, pairing verify on Container B
  const challenge = await containerA.initPairingChallengePersistent({
    ownerUid: 'user-serverless',
    machineId: 'lat-pulldown',
    deviceName: 'Physical ESP32-C3 Rig',
  });
  const paired = await containerB.verifyAndCompletePairing({
    ownerUid: 'user-serverless',
    idToken: 'fake-token',
    pairingCode: challenge.pairingCode,
    deviceId: 'esp32c3-phys-01',
    firmwareVersion: '0.4.0-esp32c3',
  });

  // Ensure plaintext secret is NOT stored unencrypted in shared blob store
  const rawDeviceBlob = sharedMap.get('device/esp32c3-phys-01') ?? '';
  assert.ok(rawDeviceBlob.length > 0);
  assert.equal(rawDeviceBlob.includes(paired.deviceSecret), false);

  // Heartbeat hits Container A (which had never seen the paired device in RAM)
  const ts = String(Date.now());
  const hbBody = JSON.stringify({
    firmwareVersion: '0.4.0-esp32c3',
    wifiRssiDbm: -48,
    actuatorVerified: false,
    eStopEngaged: false,
  });
  const sig = signDevicePayload(paired.deviceSecret, ts, hbBody);

  const authedOnA = await containerA.authenticateDeviceRequestPersistent({
    deviceId: 'esp32c3-phys-01',
    timestamp: ts,
    signature: sig,
    rawBody: hbBody,
    nonce: 'nonce-serverless-1',
  });
  containerA.handleDeviceHeartbeat({
    device: authedOnA,
    firmwareVersion: '0.4.0-esp32c3',
    wifiRssiDbm: -48,
    actuatorVerified: false,
    eStopEngaged: false,
  });
  await containerA.persistDeviceRecord('esp32c3-phys-01');

  // Container B reads shared store and sees device ONLINE with fresh heartbeat
  await containerB.hydrateUserDevicesFromSharedStore('user-serverless');
  const snapshotOnB = containerB.listDevicesForUserSync('user-serverless')[0];
  assert.equal(snapshotOnB.status, 'ONLINE');
  assert.equal(snapshotOnB.wifiRssiDbm, -48);
  assert.equal(snapshotOnB.safety.safeToActuate, false);

  // Replaying the exact same nonce on Container B fails
  await assert.rejects(
    () =>
      containerB.authenticateDeviceRequestPersistent({
        deviceId: 'esp32c3-phys-01',
        timestamp: ts,
        signature: sig,
        rawBody: hbBody,
        nonce: 'nonce-serverless-1',
      }),
    /Replay detected/i
  );
});
