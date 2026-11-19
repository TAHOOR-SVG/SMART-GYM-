import test from 'node:test';
import assert from 'node:assert/strict';
import { getExerciseById } from '../constants/exercises';
import { PersonalRecordItem, WorkoutConfig, WorkoutSessionRecord } from '../types';
import {
  buildAnalyticsSeries,
  computeDashboardMetrics,
  getLocalWeekStart,
  isSameLocalWeek,
  toLocalDateKey,
} from './analytics';
import {
  cancelWorkoutSession,
  computeExercisePersonalRecordDeltas,
  createInitialWorkoutSession,
  finalizeWorkoutSession,
  pauseWorkoutSession,
  recordSetInSession,
  resumeWorkoutSession,
  validateRecordedSetInput,
} from './sessionEngine';
import { buildWorkoutExerciseFromCatalogue } from './workoutValidation';

function makeMultiExerciseWorkout(isDraft = false): WorkoutConfig {
  const ex1 = getExerciseById('ex-lat-pulldown-wide')!;
  const ex2 = getExerciseById('ex-cable-bicep-curl')!;
  const item1 = {
    ...buildWorkoutExerciseFromCatalogue(ex1, 'i1'),
    pins: [
      { pinNumber: 1 as const, enabled: true, weightKg: 25, targetReps: 10 },
      { pinNumber: 2 as const, enabled: true, weightKg: 35, targetReps: 8 },
      { pinNumber: 3 as const, enabled: false, weightKg: 40, targetReps: 8 },
      { pinNumber: 4 as const, enabled: false, weightKg: 45, targetReps: 6 },
    ] as WorkoutConfig['pins'],
  };
  const item2 = {
    ...buildWorkoutExerciseFromCatalogue(ex2, 'i2'),
    pins: [
      { pinNumber: 1 as const, enabled: true, weightKg: 10, targetReps: 12 },
      { pinNumber: 2 as const, enabled: false, weightKg: 12.5, targetReps: 10 },
      { pinNumber: 3 as const, enabled: false, weightKg: 15, targetReps: 10 },
      { pinNumber: 4 as const, enabled: false, weightKg: 17.5, targetReps: 8 },
    ] as WorkoutConfig['pins'],
  };

  return {
    id: 'w-pull-1',
    workoutName: 'Pull Day Core',
    category: 'Pull',
    isDraft,
    machineId: item1.machineId,
    exercises: [item1, item2],
    pins: item1.pins,
    createdAt: '2026-11-19T10:00:00.000Z',
  };
}

test('prevents starting session from an unvalidated draft workout', () => {
  const draft = makeMultiExerciseWorkout(true);
  assert.throws(
    () => createInitialWorkoutSession({ workout: draft }),
    /incomplete draft/i
  );
});

test('manages full manual session lifecycle: start -> log sets -> pause -> resume -> complete & volume math', () => {
  const workout = makeMultiExerciseWorkout(false);
  let session = createInitialWorkoutSession({
    sessionId: 'sess-1',
    workout,
    executionMode: 'manual',
    startedAtIso: '2026-11-19T09:00:00.000Z',
  });

  assert.equal(session.status, 'IN_PROGRESS');
  assert.equal(session.executionMode, 'manual');
  assert.equal(session.totalPlannedSets, 3); // disabled pins excluded
  assert.equal(session.completedSetsCount, 0);

  // Record Exercise 0 Set 0 (25 kg x 10 = 250 kg)
  session = recordSetInSession({
    session,
    exerciseIndex: 0,
    setIndex: 0,
    actualWeightKg: 25,
    actualReps: 10,
    nowIso: '2026-11-19T09:02:00.000Z',
  });
  assert.equal(session.completedSetsCount, 1);
  assert.equal(session.totalReps, 10);
  assert.equal(session.totalVolumeKg, 250);
  assert.equal(session.currentExerciseIndex, 0);
  assert.equal(session.currentSetIndex, 1);

  // Pause & resume preserves progress
  session = pauseWorkoutSession(session, 120, '2026-11-19T09:02:10.000Z');
  assert.equal(session.status, 'PAUSED');
  assert.equal(session.accumulatedActiveSeconds, 120);
  assert.equal(session.completedSetsCount, 1);

  session = resumeWorkoutSession(session, '2026-11-19T09:03:00.000Z');
  assert.equal(session.status, 'IN_PROGRESS');
  assert.equal(session.pausedAt, null);

  // Record Exercise 0 Set 1 (40 kg x 8 = 320 kg) -> advances to Exercise 1 Set 0
  session = recordSetInSession({
    session,
    exerciseIndex: 0,
    setIndex: 1,
    actualWeightKg: 40,
    actualReps: 8,
    nowIso: '2026-11-19T09:05:00.000Z',
  });
  assert.equal(session.currentExerciseIndex, 1);
  assert.equal(session.currentSetIndex, 0);
  assert.equal(session.totalVolumeKg, 570);

  // Finalize with partial/logged sets
  const { finalSession, exerciseSummaries } = finalizeWorkoutSession(
    session,
    300,
    '2026-11-19T09:06:00.000Z'
  );
  assert.equal(finalSession.status, 'COMPLETED');
  assert.equal(finalSession.completedSetsCount, 2);
  assert.equal(finalSession.totalReps, 18);
  assert.equal(finalSession.totalVolumeKg, 570);
  assert.equal(finalSession.maxWeightKg, 40);
  assert.equal(exerciseSummaries.length, 1); // only exercise with completed sets

  // Duplicate completion attempt throws
  assert.throws(
    () => finalizeWorkoutSession(finalSession, 310),
    /already been completed/i
  );
});

test('cancelled sessions preserve logged sets for audit but cannot complete or trigger PRs', () => {
  const workout = makeMultiExerciseWorkout(false);
  let session = createInitialWorkoutSession({ sessionId: 'sess-cancel', workout });
  session = recordSetInSession({
    session,
    exerciseIndex: 0,
    setIndex: 0,
    actualWeightKg: 50,
    actualReps: 12,
  });

  const cancelled = cancelWorkoutSession(session, 90);
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal(cancelled.completedSetsCount, 1); // progress preserved in session doc

  assert.throws(
    () => finalizeWorkoutSession(cancelled, 100),
    /cancelled workout session/i
  );

  // Cancelled session produces zero PR updates
  const prs = computeExercisePersonalRecordDeltas(cancelled, new Map());
  assert.equal(prs.length, 0);
});

test('validates manual weight & rep bounds and updates PRs strictly per exercise', () => {
  const badReps = validateRecordedSetInput({
    weightKg: 30,
    reps: 0,
    machineId: 'lat-pulldown',
  });
  assert.equal(badReps.valid, false);

  const badWeight = validateRecordedSetInput({
    weightKg: 300,
    reps: 8,
    machineId: 'lat-pulldown',
  });
  assert.equal(badWeight.valid, false);

  const workout = makeMultiExerciseWorkout(false);
  let session = createInitialWorkoutSession({ sessionId: 'sess-pr', workout });
  session = recordSetInSession({
    session,
    exerciseIndex: 0,
    setIndex: 0,
    actualWeightKg: 45,
    actualReps: 10,
  });
  session = recordSetInSession({
    session,
    exerciseIndex: 1,
    setIndex: 0,
    actualWeightKg: 15,
    actualReps: 14,
  });
  const { finalSession } = finalizeWorkoutSession(session, 400);

  const existing = new Map<string, PersonalRecordItem>([
    [
      'ex-lat-pulldown-wide',
      {
        recordId: 'ex-lat-pulldown-wide',
        exerciseId: 'ex-lat-pulldown-wide',
        exerciseName: 'Wide-Grip Lat Pulldown',
        machineId: 'lat-pulldown',
        category: 'Back',
        maxWeightKg: 50, // higher than 45 -> keep 50!
        maxReps: 8, // lower than 10 -> update to 10!
        maxVolumeKg: 400, // lower than 450 -> update!
        maxSets: 1,
        achievedAt: '2026-11-10T10:00:00.000Z',
      },
    ],
  ]);

  const deltas = computeExercisePersonalRecordDeltas(finalSession, existing);
  assert.equal(deltas.length, 2);

  const latDelta = deltas.find((d) => d.exerciseId === 'ex-lat-pulldown-wide')!;
  assert.equal(latDelta.maxWeightKg, 50);
  assert.equal(latDelta.maxReps, 10);
  assert.equal(latDelta.maxVolumeKg, 450);
  assert.equal(latDelta.isNewOrImproved, true);

  const curlDelta = deltas.find((d) => d.exerciseId === 'ex-cable-bicep-curl')!;
  assert.equal(curlDelta.maxWeightKg, 15);
  assert.equal(curlDelta.isNewOrImproved, true);
});

test('computes zero empty states and timezone-safe weekly boundaries accurately', () => {
  const emptyMetrics = computeDashboardMetrics({
    history: [],
    weeklyTargetSessions: 4,
  });
  assert.equal(emptyMetrics.totalCompletedWorkouts, 0);
  assert.equal(emptyMetrics.sessionsThisWeek, 0);
  assert.equal(emptyMetrics.totalVolumeKg, 0);
  assert.equal(emptyMetrics.weeklyGoalPercent, 0);

  // Thursday Nov 19, 2026 reference -> Monday Nov 16..Sunday Nov 22 is same week
  const ref = new Date(2026, 10, 19, 14, 0, 0);
  const weekStart = getLocalWeekStart(ref);
  assert.equal(toLocalDateKey(weekStart), '2026-11-16');

  const mondayMorning = new Date(2026, 10, 16, 0, 5, 0).toISOString();
  const previousSunday = new Date(2026, 10, 15, 23, 55, 0).toISOString();
  assert.equal(isSameLocalWeek(mondayMorning, ref), true);
  assert.equal(isSameLocalWeek(previousSunday, ref), false);

  const records: WorkoutSessionRecord[] = [
    {
      id: 'h1',
      workoutName: 'Pull Day',
      machineId: 'lat-pulldown',
      machineName: 'Lat Pulldown',
      category: 'Back',
      executionMode: 'manual',
      completedAt: mondayMorning,
      durationSeconds: 1200,
      completedSetsCount: 3,
      totalReps: 24,
      totalVolumeKg: 600,
      maxWeightKg: 30,
      pins: [],
    },
  ];
  const series = buildAnalyticsSeries({
    records,
    timeframe: 'weekly',
    exerciseFilter: 'all',
    unit: 'lb',
    referenceDate: ref,
  });
  assert.equal(series.length, 1);
  assert.equal(series[0].sessions, 1);
  assert.ok(series[0].volume > 1300); // 600 kg -> ~1322.8 lb
});
