import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../auth/verifyFirebaseToken.ts';

interface WindowCounter {
  timestamps: number[];
}

export class UserRateLimiter {
  private readonly maxPerMinute: number;
  private readonly maxPerHour: number;
  private readonly store = new Map<string, WindowCounter>();

  constructor(maxPerMinute = 15, maxPerHour = 120) {
    this.maxPerMinute = maxPerMinute;
    this.maxPerHour = maxPerHour;
  }

  checkAndConsume(uid: string, nowMs = Date.now()): {
    allowed: boolean;
    retryAfterSeconds: number;
    remainingMinute: number;
  } {
    const oneHourAgo = nowMs - 3_600_000;
    const oneMinuteAgo = nowMs - 60_000;

    let entry = this.store.get(uid);
    if (!entry) {
      entry = { timestamps: [] };
      this.store.set(uid, entry);
    }

    entry.timestamps = entry.timestamps.filter((ts) => ts > oneHourAgo);
    const inLastMinute = entry.timestamps.filter((ts) => ts > oneMinuteAgo);

    if (inLastMinute.length >= this.maxPerMinute) {
      const oldestMin = inLastMinute[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestMin + 60_000 - nowMs) / 1000));
      return {
        allowed: false,
        retryAfterSeconds,
        remainingMinute: 0,
      };
    }

    if (entry.timestamps.length >= this.maxPerHour) {
      const oldestHour = entry.timestamps[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestHour + 3_600_000 - nowMs) / 1000));
      return {
        allowed: false,
        retryAfterSeconds,
        remainingMinute: 0,
      };
    }

    entry.timestamps.push(nowMs);
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remainingMinute: Math.max(0, this.maxPerMinute - (inLastMinute.length + 1)),
    };
  }
}

export const coachRateLimiter = new UserRateLimiter(15, 120);

export function requireCoachRateLimit(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const uid = req.auth?.uid;
  if (!uid) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHORIZED' });
    return;
  }

  const check = coachRateLimiter.checkAndConsume(uid);
  res.setHeader('X-RateLimit-Remaining', String(check.remainingMinute));

  if (!check.allowed) {
    res.setHeader('Retry-After', String(check.retryAfterSeconds));
    res.status(429).json({
      error: `Too many AI Coach requests. Try again in ${check.retryAfterSeconds}s.`,
      code: 'RATE_LIMITED',
      retryAfterSeconds: check.retryAfterSeconds,
    });
    return;
  }

  next();
}
