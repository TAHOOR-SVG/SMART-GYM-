import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISE_CATALOGUE, getCategoryCountMap, getExerciseById } from '../constants/exercises';
import { MUSCLE_CATEGORIES, getMachineById, normalizeMuscleCategory } from '../constants/machines';
import { WorkoutConfig } from '../types';
import {
  buildDefaultPinsForMachine,
  buildWorkoutExerciseFromCatalogue,
  computeWorkoutSummary,
  convertWeight,
  formatDuration,
  formatWeight,
  validateWorkoutConfiguration,
} from './workoutValidation';

test('supports all 7 muscle categories and searchable exercise catalogue metadata', () => {
  assert.deepEqual(MUSCLE_CATEGORIES, [
    'All',
    'Back',
    'Chest',
    'Shoulders',
    'Biceps',
    'Triceps',
    'Legs',
    'Core',
  ]);
  const counts = getCategoryCountMap();
  for (const cat of ['Back', 'Chest', 'Shoulders', 'Biceps', 'Triceps', 'Legs', 'Core'] as const) {
    assert.ok(counts[cat] >= 1, `Expected at least 1 exercise in ${cat}`);
  }
  for (const ex of EXERCISE_CATALOGUE) {
    assert.ok(ex.id && ex.name && ex.machineId && ex.targetMuscleGroup);
    assert.ok(ex.instructions.length >= 3);
    assert.equal(ex.availablePins, 4);
  }
  assert.equal(normalizeMuscleCategory('Arms'), 'Biceps');
});

test('validates standard four-pin Lat Pulldown configuration', () => {
  const latPulldown = getMachineById('lat-pulldown');
  assert.ok(latPulldown);

  const config: WorkoutConfig = {
    id: 'test-1',
    workoutName: 'Back Hypertrophy Pyramid',
    machineId: 'lat-pulldown',
    pins: buildDefaultPinsForMachine(latPulldown),
    createdAt: '2026-11-19T10:00:00.000Z',
  };

  const result = validateWorkoutConfiguration(config, latPulldown);
  assert.equal(result.valid, true);
  assert.equal(result.workoutNameError, undefined);
  assert.equal(result.generalError, undefined);

  const summary = computeWorkoutSummary(config);
  assert.equal(summary.enabledPinCount, 4);
  assert.equal(summary.totalReps, 26); // 5 + 5 + 8 + 8
  assert.equal(summary.totalVolumeKg, 20 * 5 + 25 * 5 + 30 * 8 + 35 * 8); // 745
  assert.equal(summary.minWeightKg, 20);
  assert.equal(summary.maxWeightKg, 35);
});

test('validates multi-exercise workouts, rest intervals, and rejects duplicate exercises', () => {
  const ex1 = getExerciseById('ex-converging-chest-press');
  const ex2 = getExerciseById('ex-cable-tricep-pushdown');
  assert.ok(ex1 && ex2);

  const item1 = buildWorkoutExerciseFromCatalogue(ex1, 'a');
  const item2 = buildWorkoutExerciseFromCatalogue(ex2, 'b');

  const multiConfig: WorkoutConfig = {
    id: 'multi-1',
    workoutName: 'Push Hypertrophy A',
    category: 'Push',
    isDraft: false,
    machineId: item1.machineId,
    exercises: [item1, item2],
    pins: item1.pins,
    createdAt: '2026-11-19T10:00:00.000Z',
  };

  const validRes = validateWorkoutConfiguration(multiConfig);
  assert.equal(validRes.valid, true);

  const summary = computeWorkoutSummary(multiConfig);
  assert.equal(summary.exerciseCount, 2);
  assert.ok(summary.enabledPinCount >= 4);
  assert.ok((summary.estimatedRestSeconds ?? 0) > 0);

  // Duplicate exercise rejection
  const dupItem = buildWorkoutExerciseFromCatalogue(ex1, 'dup');
  const dupConfig: WorkoutConfig = {
    ...multiConfig,
    exercises: [item1, dupItem],
  };
  const dupRes = validateWorkoutConfiguration(dupConfig);
  assert.equal(dupRes.valid, false);
  assert.match(dupRes.exerciseErrors?.['exitem-dup']?.exerciseError ?? '', /already added/i);
});

test('rejects configuration when all four pins are disabled', () => {
  const chestPress = getMachineById('chest-press');
  assert.ok(chestPress);

  const config: WorkoutConfig = {
    id: 'test-2',
    workoutName: 'Empty Pins Test',
    machineId: 'chest-press',
    pins: [
      { pinNumber: 1, enabled: false, weightKg: 22.5, targetReps: 8 },
      { pinNumber: 2, enabled: false, weightKg: 27.5, targetReps: 8 },
      { pinNumber: 3, enabled: false, weightKg: 32.5, targetReps: 8 },
      { pinNumber: 4, enabled: false, weightKg: 37.5, targetReps: 8 },
    ],
    createdAt: '2026-11-19T10:00:00.000Z',
  };

  const result = validateWorkoutConfiguration(config, chestPress);
  assert.equal(result.valid, false);
  assert.match(result.generalError ?? '', /at least one selector pin/i);
});

test('rejects invalid weight not in machine resistance catalogue and out-of-range reps', () => {
  const cableCurl = getMachineById('cable-bicep-curl');
  assert.ok(cableCurl);

  const config: WorkoutConfig = {
    id: 'test-3',
    workoutName: 'A',
    machineId: 'cable-bicep-curl',
    pins: [
      { pinNumber: 1, enabled: true, weightKg: 999, targetReps: 0 },
      { pinNumber: 2, enabled: false, weightKg: 10, targetReps: 55 },
      { pinNumber: 3, enabled: true, weightKg: 15, targetReps: 10 },
      { pinNumber: 4, enabled: true, weightKg: 20, targetReps: 12 },
    ],
    createdAt: '2026-11-19T10:00:00.000Z',
  };

  const result = validateWorkoutConfiguration(config, cableCurl);
  assert.equal(result.valid, false);
  assert.ok(result.workoutNameError);
  assert.ok(result.pinErrors[1].weightError);
  assert.ok(result.pinErrors[1].repsError);
  // Disabled pin 2 should not fail validation
  assert.equal(result.pinErrors[2].repsError, undefined);
});

test('converts weights and formats durations accurately', () => {
  assert.equal(convertWeight(20, 'kg'), 20);
  assert.equal(convertWeight(20, 'lb'), 44.1);
  assert.equal(formatWeight(35, 'kg'), '35 kg');
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(125), '02:05');
  assert.equal(formatDuration(3661), '01:01:01');
});
