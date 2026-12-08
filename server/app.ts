import dns from 'node:dns';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  requireFirebaseAuth,
  verifyFirebaseIdToken,
  type AuthenticatedRequest,
} from './auth/verifyFirebaseToken.ts';
import { buildCoachFitnessContext } from './coach/contextBuilder.ts';
import {
  CoachServiceError,
  generateCoachChatReply,
  generateProgressionRecommendations,
  generateWorkoutAnalysis,
  getCoachHealthStatus,
} from './coach/geminiCoachService.ts';
import { requireCoachRateLimit } from './coach/rateLimiter.ts';
import {
  getFirestoreDocAsUser,
  listFirestoreCollectionAsUser,
} from './firebase/firestoreRest.ts';
import { hardwareRegistry } from './hardware/deviceRegistry.ts';

dns.setDefaultResultOrder('ipv4first');

export interface RawBodyRequest extends Request {
  rawBody?: string;
}

const chatBodySchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty.').max(1200, 'Message too long.'),
  history: z
    .array(
      z.object({
        sender: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(1200),
      })
    )
    .max(20)
    .optional()
    .default([]),
});

const pairInitSchema = z.object({
  machineId: z.string().trim().min(2).max(64),
  deviceName: z.string().trim().min(2).max(48).optional().default('SmartGym ESP32-C3'),
});

const pairVerifySchema = z.object({
  pairingCode: z.string().trim().min(4).max(12),
  deviceId: z.string().trim().min(4).max(64),
  firmwareVersion: z.string().trim().max(32).optional(),
  deviceName: z.string().trim().max(48).optional(),
});

const pinCommandSchema = z.object({
  requestId: z.string().trim().min(4).max(96),
  pinNumber: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  weightKg: z.number().positive().max(500),
  targetReps: z.number().int().min(1).max(50),
});

const espHeartbeatSchema = z.object({
  firmwareVersion: z.string().trim().max(32).optional(),
  wifiRssiDbm: z.number().min(-120).max(0).optional(),
  actuatorVerified: z.boolean().optional(),
  eStopEngaged: z.boolean().optional(),
  safetyLockReason: z.string().max(200).nullable().optional(),
});

const espTelemetrySchema = z.object({
  simulated: z.boolean().optional(),
  telemetrySource: z.enum(['HARDWARE', 'WOKWI_SIMULATION']).optional(),
  mpu6050: z
    .object({
      status: z.enum(['HEALTHY', 'CALIBRATING', 'UNVERIFIED', 'FAULT']).optional(),
      accelMagnitudeG: z.number().min(0).max(20).optional(),
      motionDetected: z.boolean().optional(),
      repPhase: z.enum(['IDLE', 'CONCENTRIC', 'ECCENTRIC', 'FAULT']).optional(),
      repCount: z.number().int().min(0).max(5000).optional(),
    })
    .optional(),
  tof: z
    .object({
      status: z.enum(['HEALTHY', 'CALIBRATING', 'UNVERIFIED', 'FAULT']).optional(),
      distanceMm: z.number().min(0).max(4000).nullable().optional(),
      baselineRestMm: z.number().min(0).max(4000).nullable().optional(),
      stackAtRest: z.boolean().optional(),
      loadDetected: z.boolean().optional(),
    })
    .optional(),
  positionFeedback: z
    .object({
      mode: z.enum(['encoder', 'hall_effect', 'limit_switches', 'unverified']).optional(),
      status: z.enum(['HEALTHY', 'CALIBRATING', 'UNVERIFIED', 'FAULT']).optional(),
      calibrated: z.boolean().optional(),
      activePin: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).nullable().optional(),
      motorCurrentMa: z.number().min(0).max(10000).optional(),
      motorTempC: z.number().min(-20).max(150).nullable().optional(),
    })
    .optional(),
});

const espAckSchema = z.object({
  commandId: z.string().trim().min(2).max(96),
  status: z.enum([
    'PENDING',
    'ACCEPTED',
    'EXECUTING',
    'COMPLETED',
    'REJECTED',
    'FAILED',
    'EXPIRED',
  ]),
  verifiedPin: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).nullable().optional(),
  verifiedWeightKg: z.number().positive().max(500).nullable().optional(),
  reason: z.string().max(240).nullable().optional(),
});

const espErrorSchema = z.object({
  code: z.string().trim().min(2).max(40),
  severity: z.enum(['WARN', 'ERROR', 'CRITICAL']),
  message: z.string().trim().min(2).max(240),
  module: z.string().trim().min(2).max(40),
  lockSafety: z.boolean().optional(),
});

async function loadVerifiedUserCoachContext(uid: string, idToken: string) {
  const [profile, preferences, workouts, cards, plans, history, records] = await Promise.all([
    getFirestoreDocAsUser(`users/${uid}`, idToken).catch(() => null),
    getFirestoreDocAsUser(`users/${uid}/settings/preferences`, idToken).catch(() => null),
    listFirestoreCollectionAsUser(`users/${uid}/workouts`, idToken, 30).catch(() => []),
    listFirestoreCollectionAsUser(`users/${uid}/workoutCards`, idToken, 50).catch(() => []),
    listFirestoreCollectionAsUser(`users/${uid}/workoutPlans`, idToken, 10).catch(() => []),
    listFirestoreCollectionAsUser(`users/${uid}/workoutHistory`, idToken, 30).catch(() => []),
    listFirestoreCollectionAsUser(`users/${uid}/personalRecords`, idToken, 30).catch(() => []),
  ]);

  return buildCoachFitnessContext({
    profile,
    preferences,
    workouts,
    cards,
    plans,
    history,
    records,
  });
}

async function authenticateEsp32Middleware(
  req: RawBodyRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const deviceId = String(req.headers['x-device-id'] ?? '').trim();
  const timestamp = String(req.headers['x-device-timestamp'] ?? '').trim();
  const signature = String(req.headers['x-device-signature'] ?? '').trim();
  const nonce = String(req.headers['x-device-nonce'] ?? '').trim();

  if (!deviceId || !timestamp || !signature) {
    res.status(401).json({
      error: 'Missing ESP32-C3 HMAC authentication headers (X-Device-Id, X-Device-Timestamp, X-Device-Signature).',
      code: 'DEVICE_AUTH_REQUIRED',
    });
    return;
  }

  try {
    const dev = await hardwareRegistry.authenticateDeviceRequestPersistent({
      deviceId,
      timestamp,
      signature,
      rawBody: req.rawBody ?? '',
      nonce: nonce || undefined,
    });
    (req as RawBodyRequest & { espDevice?: typeof dev }).espDevice = dev;
    next();
  } catch (err) {
    const statusCode =
      (err as Error & { statusCode?: number })?.statusCode ?? 401;
    res.status(statusCode).json({
      error: err instanceof Error ? err.message : 'Device authentication failed.',
      code: 'DEVICE_UNAUTHORIZED',
    });
  }
}

function resolveAllowedCorsOrigins(): Set<string> {
  const origins = new Set<string>([
    'https://smartgymofficial.netlify.app',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]);
  for (const candidate of [
    process.env.APP_URL,
    process.env.URL,
    process.env.DEPLOY_PRIME_URL,
  ]) {
    const cleaned = candidate?.trim();
    if (cleaned && /^https?:\/\//i.test(cleaned)) {
      origins.add(cleaned.replace(/\/+$/, ''));
    }
  }
  const extra = process.env.CORS_ORIGIN?.trim();
  if (extra) {
    for (const item of extra.split(',')) {
      const cleaned = item.trim().replace(/\/+$/, '');
      if (cleaned) origins.add(cleaned);
    }
  }
  return origins;
}

function isOriginAllowed(origin: string, allowedOrigins: Set<string>): boolean {
  const normalized = origin.replace(/\/+$/, '');
  if (allowedOrigins.has(normalized)) return true;
  if (/^https:\/\/[a-z0-9-]+--smartgymofficial\.netlify\.app$/i.test(normalized)) {
    return true;
  }
  return false;
}

export interface ApiAppOptions {
  serverless?: boolean;
  maxSseDurationMs?: number;
}

export function createSmartGymApiApp(options: ApiAppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');

  const isServerless =
    options.serverless ??
    (process.env.NETLIFY === 'true' || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME));
  const maxSseDurationMs = options.maxSseDurationMs ?? (isServerless ? 18_000 : 0);

  const allowedOrigins = resolveAllowedCorsOrigins();
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && isOriginAllowed(origin, allowedOrigins)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization,Content-Type,X-Device-Id,X-Device-Timestamp,X-Device-Signature,X-Device-Nonce'
      );
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use(
    express.json({
      limit: '256kb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf.toString('utf8');
      },
    })
  );

  // ==========================================
  // 1. Gemini AI Fitness Coach Routes (/api/coach/*)
  // ==========================================
  app.get('/api/coach/health', (_req: Request, res: Response) => {
    const health = getCoachHealthStatus();
    res.status(200).json(health);
  });

  app.post(
    '/api/coach/chat',
    requireFirebaseAuth,
    requireCoachRateLimit,
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = chatBodySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid chat request payload.',
          code: 'INVALID_REQUEST',
        });
        return;
      }

      try {
        const context = await loadVerifiedUserCoachContext(req.auth!.uid, req.auth!.token);
        const result = await generateCoachChatReply({
          message: parsed.data.message,
          history: parsed.data.history,
          context,
        });
        res.status(200).json(result);
      } catch (err) {
        if (err instanceof CoachServiceError) {
          res.status(err.statusCode).json({ error: err.message, code: err.code });
          return;
        }
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unexpected AI Coach error.',
          code: 'COACH_INTERNAL_ERROR',
        });
      }
    }
  );

  app.post(
    '/api/coach/analyze',
    requireFirebaseAuth,
    requireCoachRateLimit,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const context = await loadVerifiedUserCoachContext(req.auth!.uid, req.auth!.token);
        const analysis = await generateWorkoutAnalysis(context);
        res.status(200).json(analysis);
      } catch (err) {
        if (err instanceof CoachServiceError) {
          res.status(err.statusCode).json({ error: err.message, code: err.code });
          return;
        }
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unexpected workout analysis error.',
          code: 'COACH_INTERNAL_ERROR',
        });
      }
    }
  );

  app.post(
    '/api/coach/recommendations',
    requireFirebaseAuth,
    requireCoachRateLimit,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const context = await loadVerifiedUserCoachContext(req.auth!.uid, req.auth!.token);
        const recommendations = await generateProgressionRecommendations(context);
        res.status(200).json(recommendations);
      } catch (err) {
        if (err instanceof CoachServiceError) {
          res.status(err.statusCode).json({ error: err.message, code: err.code });
          return;
        }
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unexpected recommendation error.',
          code: 'COACH_INTERNAL_ERROR',
        });
      }
    }
  );

  // ==========================================
  // 2. User ESP32-C3 Management Routes (/api/devices/*)
  // ==========================================
  app.get('/api/devices', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    await hardwareRegistry.hydrateUserDevicesFromFirestore(req.auth!.uid, req.auth!.token);
    res.status(200).json({
      devices: hardwareRegistry.listDevicesForUserSync(req.auth!.uid),
      serverTime: new Date().toISOString(),
    });
  });

  app.get('/api/devices/stream', async (req: Request, res: Response) => {
    const token =
      typeof req.query.token === 'string'
        ? req.query.token
        : req.headers.authorization?.startsWith('Bearer ')
          ? req.headers.authorization.slice('Bearer '.length).trim()
          : '';

    if (!token) {
      res.status(401).json({
        error: 'Authentication token required for live device stream.',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    let uid: string;
    try {
      const verified = await verifyFirebaseIdToken(token);
      uid = verified.uid;
      await hardwareRegistry.hydrateUserDevicesFromFirestore(uid, token);
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Invalid token.',
        code: 'INVALID_TOKEN',
      });
      return;
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const initialDevices = hardwareRegistry.listDevicesForUserSync(uid);
    let lastSerializedDevices = JSON.stringify(initialDevices);
    const initialPayload = JSON.stringify({
      type: 'devices_snapshot',
      devices: initialDevices,
      serverTime: new Date().toISOString(),
    });
    res.write('retry: 3000\n');
    res.write(`data: ${initialPayload}\n\n`);

    const unsubscribe = hardwareRegistry.subscribeOwnerSse(uid, res);
    const keepAlive = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': ping\n\n');
      }
    }, 10_000);

    let sharedPollTimer: ReturnType<typeof setInterval> | null = null;
    if (isServerless && hardwareRegistry.isSharedPersistenceEnabled()) {
      sharedPollTimer = setInterval(() => {
        if (res.writableEnded) return;
        void hardwareRegistry
          .hydrateUserDevicesFromSharedStore(uid)
          .then(() => {
            if (res.writableEnded) return;
            const nextDevices = hardwareRegistry.listDevicesForUserSync(uid);
            const nextSerialized = JSON.stringify(nextDevices);
            if (nextSerialized !== lastSerializedDevices) {
              lastSerializedDevices = nextSerialized;
              res.write(
                `data: ${JSON.stringify({
                  type: 'devices_snapshot',
                  devices: nextDevices,
                  serverTime: new Date().toISOString(),
                })}\n\n`
              );
            }
          })
          .catch(() => {
            // Ignore transient shared store read issues during SSE cycle
          });
      }, 2_000);
    }

    let serverlessTimer: ReturnType<typeof setTimeout> | null = null;
    if (maxSseDurationMs > 0) {
      serverlessTimer = setTimeout(() => {
        cleanup();
        if (!res.writableEnded) {
          res.write(': cycle\n\n');
          res.end();
        }
      }, maxSseDurationMs);
    }

    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      clearInterval(keepAlive);
      if (sharedPollTimer) clearInterval(sharedPollTimer);
      if (serverlessTimer) clearTimeout(serverlessTimer);
      unsubscribe();
    };

    req.on('close', cleanup);
    res.on('close', cleanup);
  });

  app.post(
    '/api/devices/pair/init',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = pairInitSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid pairing request.' });
        return;
      }
      try {
        const challenge = await hardwareRegistry.initPairingChallengePersistent({
          ownerUid: req.auth!.uid,
          machineId: parsed.data.machineId,
          deviceName: parsed.data.deviceName,
        });
        res.status(200).json(challenge);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Pairing init failed.' });
      }
    }
  );

  app.post(
    '/api/devices/pair/verify',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = pairVerifySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid pairing payload.' });
        return;
      }

      try {
        const result = await hardwareRegistry.verifyAndCompletePairing({
          ownerUid: req.auth!.uid,
          idToken: req.auth!.token,
          pairingCode: parsed.data.pairingCode,
          deviceId: parsed.data.deviceId,
          firmwareVersion: parsed.data.firmwareVersion,
          deviceName: parsed.data.deviceName,
        });
        res.status(200).json(result);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Pairing failed.' });
      }
    }
  );

  app.delete(
    '/api/devices/:deviceId',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        await hardwareRegistry.hydrateUserDevicesFromFirestore(req.auth!.uid, req.auth!.token);
        await hardwareRegistry.unpairDevice({
          deviceId: String(req.params.deviceId),
          ownerUid: req.auth!.uid,
          idToken: req.auth!.token,
        });
        res.status(200).json({ unpaired: true });
      } catch (err) {
        const statusCode = (err as Error & { statusCode?: number })?.statusCode ?? 400;
        res.status(statusCode).json({ error: err instanceof Error ? err.message : 'Unpair failed.' });
      }
    }
  );

  app.post(
    '/api/devices/:deviceId/connect',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        await hardwareRegistry.hydrateUserDevicesFromFirestore(req.auth!.uid, req.auth!.token);
        const deviceId = String(req.params.deviceId);
        const device = hardwareRegistry.markDeviceConnecting(deviceId, req.auth!.uid);
        await hardwareRegistry.persistDeviceRecord(deviceId);
        res.status(200).json({ device });
      } catch (err) {
        const statusCode = (err as Error & { statusCode?: number })?.statusCode ?? 400;
        res.status(statusCode).json({ error: err instanceof Error ? err.message : 'Connect failed.' });
      }
    }
  );

  app.post(
    '/api/devices/:deviceId/disconnect',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        await hardwareRegistry.hydrateUserDevicesFromFirestore(req.auth!.uid, req.auth!.token);
        const deviceId = String(req.params.deviceId);
        const device = hardwareRegistry.disconnectDeviceByUser(deviceId, req.auth!.uid);
        await hardwareRegistry.persistDeviceRecord(deviceId);
        res.status(200).json({ device });
      } catch (err) {
        const statusCode = (err as Error & { statusCode?: number })?.statusCode ?? 400;
        res.status(statusCode).json({ error: err instanceof Error ? err.message : 'Disconnect failed.' });
      }
    }
  );

  app.post(
    '/api/devices/:deviceId/estop',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        await hardwareRegistry.hydrateUserDevicesFromFirestore(req.auth!.uid, req.auth!.token);
        const deviceId = String(req.params.deviceId);
        const reason =
          typeof req.body?.reason === 'string' ? req.body.reason : 'User-triggered safety lock';
        const device = hardwareRegistry.triggerSoftwareEmergencyStop(
          deviceId,
          req.auth!.uid,
          reason
        );
        await hardwareRegistry.persistDeviceRecord(deviceId);
        res.status(200).json({ device });
      } catch (err) {
        const statusCode = (err as Error & { statusCode?: number })?.statusCode ?? 400;
        res.status(statusCode).json({ error: err instanceof Error ? err.message : 'E-Stop failed.' });
      }
    }
  );

  app.post(
    '/api/devices/:deviceId/commands',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = pinCommandSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid pin command payload.',
        });
        return;
      }

      try {
        await hardwareRegistry.hydrateUserDevicesFromFirestore(req.auth!.uid, req.auth!.token);
        const deviceId = String(req.params.deviceId);
        const result = hardwareRegistry.enqueuePinCommand({
          deviceId,
          ownerUid: req.auth!.uid,
          requestId: parsed.data.requestId,
          pinNumber: parsed.data.pinNumber,
          weightKg: parsed.data.weightKg,
          targetReps: parsed.data.targetReps,
        });
        await hardwareRegistry.persistDeviceRecord(deviceId);
        res.status(result.duplicate ? 200 : 202).json(result);
      } catch (err) {
        const statusCode = (err as Error & { statusCode?: number })?.statusCode ?? 400;
        res.status(statusCode).json({
          error: err instanceof Error ? err.message : 'Command rejected.',
        });
      }
    }
  );

  // ==========================================
  // 3. ESP32-C3 Firmware Hardware Endpoints (/api/devices/esp32/*)
  // Authenticated strictly with per-device HMAC-SHA256 signatures
  // ==========================================
  app.post(
    '/api/devices/esp32/heartbeat',
    authenticateEsp32Middleware,
    async (req: Request, res: Response) => {
      const parsed = espHeartbeatSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid heartbeat payload.' });
        return;
      }
      const dev = (req as RawBodyRequest & { espDevice: ReturnType<typeof hardwareRegistry.authenticateDeviceRequest> }).espDevice;
      const device = hardwareRegistry.handleDeviceHeartbeat({
        device: dev,
        ...parsed.data,
      });
      await hardwareRegistry.persistDeviceRecord(dev.deviceId);
      res.status(200).json({ ok: true, status: device.status, serverTime: new Date().toISOString() });
    }
  );

  app.post(
    '/api/devices/esp32/telemetry',
    authenticateEsp32Middleware,
    async (req: Request, res: Response) => {
      const parsed = espTelemetrySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid telemetry payload.' });
        return;
      }
      const dev = (req as RawBodyRequest & { espDevice: ReturnType<typeof hardwareRegistry.authenticateDeviceRequest> }).espDevice;
      const device = hardwareRegistry.handleDeviceTelemetry({
        device: dev,
        ...parsed.data,
      });
      await hardwareRegistry.persistDeviceRecord(dev.deviceId);
      res.status(200).json({ ok: true, safeToActuate: device.safety.safeToActuate });
    }
  );

  app.get(
    '/api/devices/esp32/poll',
    authenticateEsp32Middleware,
    async (req: Request, res: Response) => {
      const dev = (req as RawBodyRequest & { espDevice: ReturnType<typeof hardwareRegistry.authenticateDeviceRequest> }).espDevice;
      const pendingCommands = hardwareRegistry.pollPendingCommands(dev);
      await hardwareRegistry.persistDeviceRecord(dev.deviceId);
      res.status(200).json({ commands: pendingCommands });
    }
  );

  app.post(
    '/api/devices/esp32/ack',
    authenticateEsp32Middleware,
    async (req: Request, res: Response) => {
      const parsed = espAckSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid ack payload.' });
        return;
      }
      const dev = (req as RawBodyRequest & { espDevice: ReturnType<typeof hardwareRegistry.authenticateDeviceRequest> }).espDevice;
      try {
        const command = hardwareRegistry.handleDeviceAck({
          device: dev,
          ...parsed.data,
        });
        await hardwareRegistry.persistDeviceRecord(dev.deviceId);
        res.status(200).json({ ok: true, command });
      } catch (err) {
        await hardwareRegistry.persistDeviceRecord(dev.deviceId);
        const statusCode = (err as Error & { statusCode?: number })?.statusCode ?? 400;
        res.status(statusCode).json({ error: err instanceof Error ? err.message : 'Ack rejected.' });
      }
    }
  );

  app.post(
    '/api/devices/esp32/errors',
    authenticateEsp32Middleware,
    async (req: Request, res: Response) => {
      const parsed = espErrorSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid error log payload.' });
        return;
      }
      const dev = (req as RawBodyRequest & { espDevice: ReturnType<typeof hardwareRegistry.authenticateDeviceRequest> }).espDevice;
      const device = hardwareRegistry.recordDeviceError({
        device: dev,
        ...parsed.data,
      });
      await hardwareRegistry.persistDeviceRecord(dev.deviceId);
      res.status(200).json({ ok: true, status: device.status });
    }
  );

  // Return clean 404 JSON for unknown /api/* routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
  });

  // Ensure /api/* errors (such as malformed JSON payloads) always return JSON, never HTML
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) {
      res.end();
      return;
    }
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : typeof (err as { statusCode?: unknown })?.statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 500;
    const message =
      err instanceof Error && err.message ? err.message : 'Unexpected SmartGym API error.';
    res.status(status).json({
      error: message,
      code: status === 400 ? 'BAD_REQUEST' : 'API_INTERNAL_ERROR',
    });
  });

  if (!isServerless) {
    hardwareRegistry.startWatchdog();
  }

  return app;
}
