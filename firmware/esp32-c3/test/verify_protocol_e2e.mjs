import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = process.env.SMARTGYM_SERVER_URL || 'http://localhost:3000';
const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));

function signDevice(secret, timestamp, rawBody) {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}

async function signedDeviceFetch(deviceId, deviceSecret, urlPath, method, bodyObj, overrides = {}) {
  const rawBody = bodyObj === undefined ? '' : JSON.stringify(bodyObj);
  const ts = overrides.timestamp ?? String(Date.now());
  const nonce = overrides.nonce ?? crypto.randomBytes(8).toString('hex');
  const sig = overrides.signature ?? signDevice(deviceSecret, ts, rawBody);

  const headers = {
    'X-Device-Id': deviceId,
    'X-Device-Timestamp': ts,
    'X-Device-Nonce': nonce,
    'X-Device-Signature': sig,
  };
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    body: method === 'POST' ? rawBody : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, ts, nonce, sig, rawBody };
}

async function createTempUser() {
  const email = `wokwi-e2e-${Date.now()}-${Math.floor(Math.random() * 10000)}@smartgym.test`;
  const password = 'WokwiSimTest!234';
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${firebaseCfg.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  const data = await res.json();
  if (!data.idToken) {
    throw new Error(`Firebase signup failed: ${JSON.stringify(data)}`);
  }
  return { email, uid: data.localId, idToken: data.idToken };
}

async function deleteTempUser(user) {
  if (!user?.idToken) return;
  await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${firebaseCfg.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: user.idToken }),
    }
  );
}

async function run() {
  let user = null;
  const simDeviceId = `esp32c3-wokwi-e2e-${Date.now().toString().slice(-6)}`;

  try {
    // 1. Public server reachability & HTTP Date header sync
    const healthRes = await fetch(`${BASE_URL}/api/coach/health`);
    assert.equal(healthRes.status, 200);
    assert.ok(healthRes.headers.get('date'), 'Server must emit HTTP Date header for Wokwi clock sync');
    console.log('1. Server reachability + HTTP Date sync: PASS');

    // 2. Firebase user auth + device pairing
    user = await createTempUser();
    const userHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${user.idToken}`,
    };

    const initRes = await fetch(`${BASE_URL}/api/devices/pair/init`, {
      method: 'POST',
      headers: userHeaders,
      body: JSON.stringify({
        machineId: 'lat-pulldown',
        deviceName: 'Wokwi Virtual ESP32-C3',
      }),
    });
    assert.equal(initRes.status, 200);
    const challenge = await initRes.json();
    assert.ok(challenge.pairingCode);

    const verifyRes = await fetch(`${BASE_URL}/api/devices/pair/verify`, {
      method: 'POST',
      headers: userHeaders,
      body: JSON.stringify({
        pairingCode: challenge.pairingCode,
        deviceId: simDeviceId,
        firmwareVersion: '0.4.0-esp32c3-wokwi-sim',
        deviceName: 'Wokwi Virtual ESP32-C3',
      }),
    });
    assert.equal(verifyRes.status, 200);
    const paired = await verifyRes.json();
    assert.equal(paired.device.deviceId, simDeviceId);
    assert.equal(paired.device.actuatorVerified, false);
    assert.ok(paired.deviceSecret.startsWith('sgdev_'));
    console.log('2. Pairing init & verify: PASS');

    // 3. Authenticated Heartbeat (unverified actuators)
    const hb1 = await signedDeviceFetch(
      simDeviceId,
      paired.deviceSecret,
      '/api/devices/esp32/heartbeat',
      'POST',
      {
        firmwareVersion: '0.4.0-esp32c3-wokwi-sim',
        wifiRssiDbm: -42,
        actuatorVerified: false,
        eStopEngaged: false,
        safetyLockReason: null,
      }
    );
    assert.equal(hb1.status, 200);
    assert.equal(hb1.json.status, 'ONLINE');
    console.log('3. HMAC-SHA256 authenticated heartbeat: PASS');

    // 4. Simulated Telemetry submission (resting, then lifted)
    const telRest = await signedDeviceFetch(
      simDeviceId,
      paired.deviceSecret,
      '/api/devices/esp32/telemetry',
      'POST',
      {
        simulated: true,
        telemetrySource: 'WOKWI_SIMULATION',
        mpu6050: {
          status: 'HEALTHY',
          accelMagnitudeG: 1.0,
          motionDetected: false,
          repPhase: 'IDLE',
          repCount: 0,
        },
        tof: {
          status: 'HEALTHY',
          distanceMm: 120,
          baselineRestMm: 120,
          stackAtRest: true,
          loadDetected: false,
        },
        positionFeedback: {
          mode: 'unverified',
          status: 'UNVERIFIED',
          calibrated: false,
          activePin: null,
          motorCurrentMa: 0,
        },
      }
    );
    assert.equal(telRest.status, 200);
    assert.equal(telRest.json.safeToActuate, false, 'Wokwi simulator must NEVER report safeToActuate=true');

    const telLift = await signedDeviceFetch(
      simDeviceId,
      paired.deviceSecret,
      '/api/devices/esp32/telemetry',
      'POST',
      {
        simulated: true,
        telemetrySource: 'WOKWI_SIMULATION',
        mpu6050: {
          status: 'HEALTHY',
          accelMagnitudeG: 1.28,
          motionDetected: true,
          repPhase: 'CONCENTRIC',
          repCount: 1,
        },
        tof: {
          status: 'HEALTHY',
          distanceMm: 340,
          baselineRestMm: 120,
          stackAtRest: false,
          loadDetected: true,
        },
        positionFeedback: {
          mode: 'unverified',
          status: 'UNVERIFIED',
          calibrated: false,
          activePin: null,
          motorCurrentMa: 0,
        },
      }
    );
    assert.equal(telLift.status, 200);
    assert.equal(telLift.json.safeToActuate, false);
    console.log('4. Simulated telemetry submission (rest & lifted): PASS');

    // 5. Safety gate blocks motor pin commands (409)
    const cmdAttempt = await fetch(`${BASE_URL}/api/devices/${simDeviceId}/commands`, {
      method: 'POST',
      headers: userHeaders,
      body: JSON.stringify({
        requestId: `wokwi-cmd-${Date.now()}`,
        pinNumber: 2,
        weightKg: 35,
        targetReps: 8,
      }),
    });
    assert.equal(cmdAttempt.status, 409);
    const cmdErr = await cmdAttempt.json();
    assert.match(cmdErr.error, /Safety interlock blocked actuation/i);
    console.log('5. Unsafe actuator command rejected (409): PASS');

    // 6. Command polling (signed GET)
    const poll = await signedDeviceFetch(
      simDeviceId,
      paired.deviceSecret,
      '/api/devices/esp32/poll',
      'GET'
    );
    assert.equal(poll.status, 200);
    assert.deepEqual(poll.json.commands, []);
    console.log('6. Signed command polling: PASS');

    // 7. Firmware error log endpoint
    const errLog = await signedDeviceFetch(
      simDeviceId,
      paired.deviceSecret,
      '/api/devices/esp32/errors',
      'POST',
      {
        code: 'ACTUATOR_UNVERIFIED',
        severity: 'WARN',
        message: 'Wokwi sim boot check: actuators locked OFF.',
        module: 'MotorController',
      }
    );
    assert.equal(errLog.status, 200);
    console.log('7. Firmware error log upload: PASS');

    // 8. Replay protection (reused nonce + expired timestamp)
    const replay = await signedDeviceFetch(
      simDeviceId,
      paired.deviceSecret,
      '/api/devices/esp32/heartbeat',
      'POST',
      {
        firmwareVersion: '0.4.0-esp32c3-wokwi-sim',
        wifiRssiDbm: -42,
        actuatorVerified: false,
        eStopEngaged: false,
        safetyLockReason: null,
      },
      { timestamp: hb1.ts, nonce: hb1.nonce, signature: hb1.sig }
    );
    assert.equal(replay.status, 401);
    assert.match(replay.json.error, /Replay detected/i);

    const stale = await signedDeviceFetch(
      simDeviceId,
      paired.deviceSecret,
      '/api/devices/esp32/heartbeat',
      'POST',
      { firmwareVersion: '0.4.0-esp32c3-wokwi-sim' },
      { timestamp: String(Date.now() - 180_000) }
    );
    assert.equal(stale.status, 401);
    console.log('8. Replay protection & timestamp window: PASS');

    // 9. Virtual E-Stop engage + release
    const virtEstop = await signedDeviceFetch(
      simDeviceId,
      paired.deviceSecret,
      '/api/devices/esp32/heartbeat',
      'POST',
      {
        firmwareVersion: '0.4.0-esp32c3-wokwi-sim',
        actuatorVerified: false,
        eStopEngaged: true,
        safetyLockReason: '[SIMULATION] Virtual E-Stop button pressed in Wokwi.',
      }
    );
    assert.equal(virtEstop.status, 200);
    assert.equal(virtEstop.json.status, 'SAFETY_LOCKED');

    const virtRelease = await signedDeviceFetch(
      simDeviceId,
      paired.deviceSecret,
      '/api/devices/esp32/heartbeat',
      'POST',
      {
        firmwareVersion: '0.4.0-esp32c3-wokwi-sim',
        actuatorVerified: false,
        eStopEngaged: false,
        safetyLockReason: null,
      }
    );
    assert.equal(virtRelease.status, 200);
    assert.equal(virtRelease.json.status, 'ONLINE');
    console.log('9. Virtual E-Stop engage/release: PASS');

    // 10. Server Software Emergency Stop + persistence across heartbeats
    const swEstop = await fetch(`${BASE_URL}/api/devices/${simDeviceId}/estop`, {
      method: 'POST',
      headers: userHeaders,
      body: JSON.stringify({ reason: 'Wokwi E2E software safety lock test' }),
    });
    assert.equal(swEstop.status, 200);
    const swBody = await swEstop.json();
    assert.equal(swBody.device.status, 'SAFETY_LOCKED');

    const hbAfterSwEstop = await signedDeviceFetch(
      simDeviceId,
      paired.deviceSecret,
      '/api/devices/esp32/heartbeat',
      'POST',
      {
        firmwareVersion: '0.4.0-esp32c3-wokwi-sim',
        actuatorVerified: false,
        eStopEngaged: false,
        safetyLockReason: null,
      }
    );
    assert.equal(hbAfterSwEstop.status, 200);
    assert.equal(hbAfterSwEstop.json.status, 'SAFETY_LOCKED');
    console.log('10. Server Software Emergency Stop persistence: PASS');

    // Clean up paired device
    const unpairRes = await fetch(`${BASE_URL}/api/devices/${simDeviceId}`, {
      method: 'DELETE',
      headers: userHeaders,
    });
    assert.equal(unpairRes.status, 200);
    console.log('11. Unpair cleanup: PASS');
    console.log('\nALL WOKWI PROTOCOL E2E CHECKS PASSED.');
  } finally {
    await deleteTempUser(user);
  }
}

run().catch((err) => {
  console.error('Wokwi protocol E2E check failed:', err);
  process.exit(1);
});
