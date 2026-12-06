import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCoachFitnessContext,
  detectStagnationSignals,
  formatCoachPromptContext,
} from './contextBuilder.ts';
import { getCoachHealthStatus } from './geminiCoachService.ts';
import { UserRateLimiter } from './rateLimiter.ts';

test('buildCoachFitnessContext strips PII and computes volume trend + stagnation signals', () => {
  const now = new Date('2026-11-22T12:00:00Z').getTime();
  const ctx = buildCoachFitnessContext({
    profile: {
      uid: 'secret-uid-123',
      email: 'private@example.com',
      fullName: 'Alex Mercer',
      fitnessGoal: 'Strength',
      weeklyTargetSessions: 4,
      preferredSplit: 'Push / Pull / Legs',
      preferredUnit: 'kg',
    },
    preferences: {
      unit: 'kg',
      privacy: { shareProgressWithCoach: true },
    },
    workouts: [
      {
        workoutId: 'w-lat',
        workoutName: 'Back Hypertrophy',
        machineId: 'lat-pulldown',
        machineName: 'Lat Pulldown',
        targetMuscleGroup: 'Back',
        pins: [
          { pinNumber: 1, enabled: true, weight: 20, repetitions: 10 },
          { pinNumber: 2, enabled: true, weight: 25, repetitions: 8 },
          { pinNumber: 3, enabled: false, weight: 30, repetitions: 8 },
          { pinNumber: 4, enabled: false, weight: 35, repetitions: 6 },
        ],
      },
    ],
    plans: [
      {
        planName: '4-Day Strength',
        splitType: 'Push Day',
        isActive: true,
        days: [{ completedSessionId: 's1' }, { completedSessionId: null }],
      },
    ],
    history: [
      {
        historyId: 'h1',
        workoutName: 'Back Hypertrophy',
        machineId: 'lat-pulldown',
        machineName: 'Lat Pulldown',
        category: 'Back',
        executionMode: 'manual',
        durationSeconds: 1800,
        completedSetsCount: 4,
        totalReps: 32,
        totalVolumeKg: 900,
        maxWeightKg: 35,
        completedAt: '2026-11-21T10:00:00Z',
      },
      {
        historyId: 'h2',
        workoutName: 'Back Hypertrophy',
        machineId: 'lat-pulldown',
        machineName: 'Lat Pulldown',
        category: 'Back',
        executionMode: 'manual',
        durationSeconds: 1800,
        completedSetsCount: 4,
        totalReps: 32,
        totalVolumeKg: 900,
        maxWeightKg: 35,
        completedAt: '2026-11-18T10:00:00Z',
      },
      {
        historyId: 'h3',
        workoutName: 'Back Hypertrophy',
        machineId: 'lat-pulldown',
        machineName: 'Lat Pulldown',
        category: 'Back',
        executionMode: 'manual',
        durationSeconds: 1800,
        completedSetsCount: 4,
        totalReps: 32,
        totalVolumeKg: 900,
        maxWeightKg: 35,
        completedAt: '2026-11-12T10:00:00Z',
      },
    ],
    records: [
      {
        exerciseId: 'lat-pulldown-wide',
        exerciseName: 'Wide-Grip Lat Pulldown',
        machineId: 'lat-pulldown',
        maxWeightKg: 35,
        maxReps: 10,
        maxVolumeKg: 900,
      },
    ],
    nowMs: now,
  });

  assert.equal(ctx.athleteFirstName, 'Alex');
  assert.equal(ctx.stagnationSignals.length, 1);
  assert.equal(ctx.stagnationSignals[0].stalledMaxWeightKg, 35);
  assert.equal(ctx.metrics.daysSinceLastSession, 1);

  const formatted = formatCoachPromptContext(ctx);
  assert.equal(formatted.includes('private@example.com'), false);
  assert.equal(formatted.includes('secret-uid-123'), false);
  assert.equal(formatted.includes('Back Hypertrophy'), true);
});

test('buildCoachFitnessContext omits workouts and history when shareProgressWithCoach is false', () => {
  const ctx = buildCoachFitnessContext({
    profile: { fullName: 'Jordan', fitnessGoal: 'Hypertrophy' },
    preferences: { privacy: { shareProgressWithCoach: false } },
    workouts: [{ workoutId: 'w1', workoutName: 'Secret Workout' }],
    plans: [],
    history: [{ historyId: 'h1', workoutName: 'Secret Workout', maxWeightKg: 50, totalVolumeKg: 500 }],
    records: [{ exerciseId: 'e1', maxWeightKg: 50, maxReps: 10 }],
  });

  assert.equal(ctx.shareProgressWithCoach, false);
  assert.equal(ctx.recentHistory.length, 0);
  assert.equal(ctx.savedWorkouts.length, 0);
  assert.equal(ctx.personalRecords.length, 0);
});

test('detectStagnationSignals ignores sessions that are progressing in weight or volume', () => {
  const signals = detectStagnationSignals([
    {
      historyId: 'h1',
      workoutName: 'Chest Press',
      sourceCardId: null,
      sourceCardVersion: null,
      sourceCardName: null,
      machineId: 'chest-press',
      machineName: 'Chest Press',
      category: 'Chest',
      executionMode: 'manual',
      durationSeconds: 1200,
      completedSetsCount: 4,
      skippedSetsCount: 0,
      totalReps: 32,
      totalVolumeKg: 1400,
      maxWeightKg: 47.5,
      completedAt: '2026-11-20T10:00:00Z',
    },
    {
      historyId: 'h2',
      workoutName: 'Chest Press',
      sourceCardId: null,
      sourceCardVersion: null,
      sourceCardName: null,
      machineId: 'chest-press',
      machineName: 'Chest Press',
      category: 'Chest',
      executionMode: 'manual',
      durationSeconds: 1200,
      completedSetsCount: 4,
      skippedSetsCount: 0,
      totalReps: 32,
      totalVolumeKg: 1200,
      maxWeightKg: 42.5,
      completedAt: '2026-11-17T10:00:00Z',
    },
    {
      historyId: 'h3',
      workoutName: 'Chest Press',
      sourceCardId: null,
      sourceCardVersion: null,
      sourceCardName: null,
      machineId: 'chest-press',
      machineName: 'Chest Press',
      category: 'Chest',
      executionMode: 'manual',
      durationSeconds: 1200,
      completedSetsCount: 4,
      skippedSetsCount: 0,
      totalReps: 32,
      totalVolumeKg: 1100,
      maxWeightKg: 37.5,
      completedAt: '2026-11-14T10:00:00Z',
    },
  ]);

  assert.equal(signals.length, 0);
});

test('buildCoachFitnessContext aggregates card-wise actual completed history and respects privacy opt-out', () => {
  const sharedCtx = buildCoachFitnessContext({
    profile: { fullName: 'Morgan Reid', fitnessGoal: 'Strength' },
    preferences: { privacy: { shareProgressWithCoach: true } },
    workouts: [],
    cards: [
      {
        cardId: 'card-pull-a',
        name: 'Pull Power A',
        category: 'Pull',
        status: 'active',
        version: 2,
        isFavorite: true,
        estimatedDurationMinutes: 24,
        exercises: [
          {
            id: 'ex-1',
            exerciseId: 'lat-pulldown-wide',
            exerciseName: 'Wide-Grip Lat Pulldown',
            machineId: 'lat-pulldown',
            machineName: 'Lat Pulldown',
            targetMuscleGroup: 'Back',
            restSeconds: 90,
            notes: 'Control eccentric tempo',
            pins: [{ pinNumber: 1, enabled: true, weightKg: 35, targetReps: 10 }],
          },
        ],
      },
    ],
    plans: [],
    history: [
      {
        historyId: 'hist-2',
        workoutName: 'Pull Power A',
        sourceCardId: 'card-pull-a',
        sourceCardVersion: 2,
        sourceCardName: 'Pull Power A',
        completedSetsCount: 3,
        skippedSetsCount: 1,
        totalReps: 26,
        totalVolumeKg: 1020,
        maxWeightKg: 40,
        completedAt: '2026-11-22T10:00:00Z',
      },
      {
        historyId: 'hist-1',
        workoutName: 'Pull Power A',
        sourceCardId: 'card-pull-a',
        sourceCardVersion: 1,
        sourceCardName: 'Pull Power A',
        completedSetsCount: 4,
        skippedSetsCount: 0,
        totalReps: 32,
        totalVolumeKg: 1120,
        maxWeightKg: 35,
        completedAt: '2026-11-15T10:00:00Z',
      },
    ],
    records: [],
  });

  assert.equal(sharedCtx.savedCards.length, 1);
  assert.equal(sharedCtx.cardPerformanceSummaries.length, 1);
  assert.equal(sharedCtx.cardPerformanceSummaries[0].sessionsCount, 2);
  assert.equal(sharedCtx.cardPerformanceSummaries[0].completedSetsTotal, 7);
  assert.equal(sharedCtx.cardPerformanceSummaries[0].skippedSetsTotal, 1);
  assert.equal(sharedCtx.cardPerformanceSummaries[0].progressionDeltaKg, 5);

  const promptText = formatCoachPromptContext(sharedCtx);
  assert.equal(promptText.includes('Pull Power A'), true);
  assert.equal(promptText.includes('Control eccentric tempo'), true);
  assert.equal(promptText.includes('delta vs prior: +5kg'), true);

  const privateCtx = buildCoachFitnessContext({
    profile: { fullName: 'Morgan Reid' },
    preferences: { privacy: { shareProgressWithCoach: false } },
    workouts: [],
    cards: [{ cardId: 'card-secret', name: 'Private Card', exercises: [{ exerciseName: 'Row', pins: [] }] }],
    plans: [],
    history: [],
    records: [],
  });
  assert.equal(privateCtx.savedCards.length, 0);
  assert.equal(privateCtx.cardPerformanceSummaries.length, 0);
});

test('UserRateLimiter enforces per-user isolation and retry-after window', () => {
  const limiter = new UserRateLimiter(2, 10);
  const t0 = 1_700_000_000_000;

  assert.equal(limiter.checkAndConsume('user-a', t0).allowed, true);
  assert.equal(limiter.checkAndConsume('user-a', t0 + 1000).allowed, true);
  const blocked = limiter.checkAndConsume('user-a', t0 + 2000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  // Different user has independent quota
  assert.equal(limiter.checkAndConsume('user-b', t0 + 2000).allowed, true);

  // After 61s window expires, user-a can send again
  assert.equal(limiter.checkAndConsume('user-a', t0 + 61_000).allowed, true);
});

test('getCoachHealthStatus honestly reports unconfigured when GEMINI_API_KEY is absent', () => {
  const previous = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  const status = getCoachHealthStatus();
  assert.equal(status.configured, false);
  assert.equal(status.status, 'unconfigured');
  if (previous !== undefined) {
    process.env.GEMINI_API_KEY = previous;
  }
});
