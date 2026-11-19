import test from 'node:test';
import assert from 'node:assert/strict';
import { getMachineById } from '../../constants/machines';
import { WorkoutConfig } from '../../types';
import { FirestoreWorkoutDoc } from '../../types/firebase';
import { validateWorkoutConfiguration } from '../../utils/workoutValidation';
import {
  fromFirestorePins,
  mapFirestoreWorkoutToApp,
  toFirestorePins,
} from './workoutMappers';

test('toFirestorePins and fromFirestorePins preserve valid four-pin workout structure', () => {
  const latPulldown = getMachineById('lat-pulldown');
  assert.ok(latPulldown);

  const pins: WorkoutConfig['pins'] = [
    { pinNumber: 1, enabled: true, weightKg: 20, targetReps: 10 },
    { pinNumber: 2, enabled: true, weightKg: 30, targetReps: 8 },
    { pinNumber: 3, enabled: false, weightKg: 40, targetReps: 6 },
    { pinNumber: 4, enabled: true, weightKg: 45, targetReps: 5 },
  ];

  const firestorePins = toFirestorePins(pins, latPulldown);
  assert.equal(firestorePins.length, 4);
  assert.deepEqual(firestorePins[0], {
    pinNumber: 1,
    enabled: true,
    weight: 20,
    repetitions: 10,
  });

  const roundTrip = fromFirestorePins(firestorePins);
  assert.deepEqual(roundTrip, pins);
});

test('toFirestorePins sanitizes disabled pins with out-of-bounds values to satisfy Firestore security rules', () => {
  const chestPress = getMachineById('chest-press');
  assert.ok(chestPress);

  const pins: WorkoutConfig['pins'] = [
    { pinNumber: 1, enabled: true, weightKg: 22.5, targetReps: 10 },
    { pinNumber: 2, enabled: false, weightKg: 0, targetReps: 0 },
    { pinNumber: 3, enabled: false, weightKg: 999, targetReps: 120 },
    { pinNumber: 4, enabled: false, weightKg: -5, targetReps: 8 },
  ];

  const firestorePins = toFirestorePins(pins, chestPress);
  for (const pin of firestorePins) {
    assert.ok(pin.weight > 0 && pin.weight <= 500, `Expected weight > 0 and <= 500, got ${pin.weight}`);
    assert.ok(
      Number.isInteger(pin.repetitions) && pin.repetitions >= 1 && pin.repetitions <= 50,
      `Expected repetitions in 1..50, got ${pin.repetitions}`
    );
  }
});

test('mapFirestoreWorkoutToApp maps document fields and keeps workout validation synchronized', () => {
  const docData = {
    workoutId: 'w-123',
    uid: 'user-abc',
    workoutName: 'Pull Day Strength',
    machineId: 'lat-pulldown',
    machineName: 'Lat Pulldown',
    exerciseName: 'Lat Pulldown',
    targetMuscleGroup: 'Back',
    pins: [
      { pinNumber: 1, enabled: true, weight: 25, repetitions: 10 },
      { pinNumber: 2, enabled: true, weight: 30, repetitions: 8 },
      { pinNumber: 3, enabled: true, weight: 35, repetitions: 6 },
      { pinNumber: 4, enabled: false, weight: 40, repetitions: 5 },
    ],
    createdAt: { toDate: () => new Date('2026-11-19T10:00:00.000Z') },
    updatedAt: { toDate: () => new Date('2026-11-19T12:00:00.000Z') },
  } as unknown as FirestoreWorkoutDoc;

  const mapped = mapFirestoreWorkoutToApp(docData);
  assert.equal(mapped.id, 'w-123');
  assert.equal(mapped.workoutName, 'Pull Day Strength');
  assert.equal(mapped.machineId, 'lat-pulldown');
  assert.equal(mapped.createdAt, '2026-11-19T12:00:00.000Z');

  const machine = getMachineById(mapped.machineId);
  assert.ok(machine);
  const validation = validateWorkoutConfiguration(mapped, machine);
  assert.equal(validation.valid, true);
});
