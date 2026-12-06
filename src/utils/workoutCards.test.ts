import test from 'node:test';
import assert from 'node:assert/strict';
import { getExerciseById } from '../constants/exercises';
import { WorkoutCard, WorkoutSessionRecord } from '../types';
import {
  createInitialWorkoutSession,
  finalizeWorkoutSession,
  recordSetInSession,
  skipSetInSession,
} from './sessionEngine';
import {
  buildImmutableCardSnapshot,
  computeSessionCompletionSummary,
  estimateCardDurationMinutes,
  filterAndSortWorkoutCards,
  findPreviousCardSession,
  validateWorkoutCard,
  workoutConfigToCardDraft,
} from './workoutCards';
import { buildWorkoutExerciseFromCatalogue } from './workoutValidation';

function makeSampleCard(overrides?: Partial<WorkoutCard>): WorkoutCard {
  const ex1 = buildWorkoutExerciseFromCatalogue(getExerciseById('ex-lat-pulldown-wide')!, 'c1');
  ex1.notes = 'Pause 1s at collarbone';
  const ex2 = buildWorkoutExerciseFromCatalogue(getExerciseById('ex-cable-bicep-curl')!, 'c2');

  return {
    id: 'card-pull-1',
    name: 'Back & Biceps Power Card',
    description: 'Progressive 4-pin vertical pull followed by constant tension curls.',
    category: 'Pull',
    exercises: [ex1, ex2],
    estimatedDurationMinutes: 25,
    status: 'active',
    isFavorite: true,
    version: 2,
    lastPerformedAt: '2026-11-20T10:00:00.000Z',
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
    ...overrides,
  };
}

test('validates WorkoutCard constraints including name, description, and exercise notes', () => {
  const validCard = makeSampleCard();
  assert.equal(validateWorkoutCard(validCard).valid, true);

  const badName = makeSampleCard({ name: 'A' });
  assert.equal(validateWorkoutCard(badName).valid, false);

  const longDesc = makeSampleCard({ description: 'x'.repeat(305) });
  assert.equal(validateWorkoutCard(longDesc).valid, false);
  assert.ok(validateWorkoutCard(longDesc).descriptionError);

  const longNoteEx = { ...validCard.exercises[0], notes: 'n'.repeat(250) };
  const badNotes = makeSampleCard({ exercises: [longNoteEx] });
  assert.equal(validateWorkoutCard(badNotes).valid, false);
  assert.ok(validateWorkoutCard(badNotes).notesErrors[longNoteEx.id]);
});

test('estimates positive duration from enabled pin sets and rest intervals', () => {
  const card = makeSampleCard();
  const mins = estimateCardDurationMinutes(card.exercises);
  assert.ok(mins >= 10 && mins <= 90);
});

test('immutable session snapshot isolates live session even when source card is later mutated', () => {
  const card = makeSampleCard({ version: 3 });
  const snapshot = buildImmutableCardSnapshot(card, '2026-11-25T09:00:00.000Z');

  let session = createInitialWorkoutSession({
    sessionId: 'sess-card-1',
    card,
    executionMode: 'manual',
    startedAtIso: '2026-11-25T09:00:00.000Z',
  });

  // Mutate original card object completely after session starts
  card.name = 'Completely Renamed Card';
  card.version = 9;
  card.exercises[0].pins[0].weightKg = 95;
  card.exercises[0].notes = 'Changed note';

  assert.equal(session.sourceCardId, 'card-pull-1');
  assert.equal(session.sourceCardVersion, 3);
  assert.equal(session.sourceCardName, 'Back & Biceps Power Card');
  assert.equal(session.configSnapshot?.name, 'Back & Biceps Power Card');
  assert.equal(session.configSnapshot?.version, 3);
  assert.equal(session.exercises[0].sets[0].targetWeightKg, snapshot.exercises[0].pins[0].weightKg);
  assert.equal(session.exercises[0].notes, 'Pause 1s at collarbone');
});

test('skipSetInSession marks set skipped without inflating completed reps or volume', () => {
  const card = makeSampleCard();
  let session = createInitialWorkoutSession({
    sessionId: 'sess-skip-1',
    card,
    executionMode: 'manual',
    startedAtIso: '2026-11-25T09:00:00.000Z',
  });

  // Log set 0
  session = recordSetInSession({
    session,
    exerciseIndex: 0,
    setIndex: 0,
    actualWeightKg: 20,
    actualReps: 8,
  });

  // Skip set 1
  session = skipSetInSession({
    session,
    exerciseIndex: 0,
    setIndex: 1,
  });

  assert.equal(session.completedSetsCount, 1);
  assert.equal(session.skippedSetsCount, 1);
  assert.equal(session.totalReps, 8);
  assert.equal(session.totalVolumeKg, 160);
  assert.equal(session.exercises[0].sets[1].skipped, true);
  assert.equal(session.exercises[0].sets[1].completed, false);

  const { finalSession, exerciseSummaries } = finalizeWorkoutSession(session, 900);
  const previousRecord: WorkoutSessionRecord = {
    id: 'hist-prev',
    sourceCardId: 'card-pull-1',
    sourceCardVersion: 1,
    sourceCardName: 'Back & Biceps Power Card',
    workoutName: 'Back & Biceps Power Card',
    machineId: 'lat-pulldown',
    machineName: 'Lat Pulldown',
    category: 'Back',
    executionMode: 'manual',
    completedAt: '2026-11-18T10:00:00.000Z',
    durationSeconds: 1000,
    completedSetsCount: 1,
    totalReps: 6,
    totalVolumeKg: 120,
    maxWeightKg: 20,
    pins: [],
  };

  const prev = findPreviousCardSession([previousRecord], finalSession.sourceCardId, finalSession.id);
  const summary = computeSessionCompletionSummary({
    completedSession: finalSession,
    historyId: finalSession.id,
    exerciseSummaries,
    previousCardSession: prev,
    newPersonalRecordsCount: 1,
    improvedPrExerciseIds: ['ex-lat-pulldown-wide'],
  });

  assert.equal(summary.completedSetsCount, 1);
  assert.equal(summary.skippedSetsCount, 1);
  assert.equal(summary.incompleteSetsCount, finalSession.totalPlannedSets - 2);
  assert.equal(summary.previousComparison?.volumeDeltaKg, 40);
  assert.equal(summary.previousComparison?.repsDelta, 2);
  assert.equal(summary.previousComparison?.durationDeltaSeconds, -100);
});

test('filterAndSortWorkoutCards filters status, category, search, favorites, and sorts reliably', () => {
  const c1 = makeSampleCard({
    id: 'c1',
    name: 'Alpha Push',
    category: 'Push',
    status: 'active',
    isFavorite: true,
    estimatedDurationMinutes: 30,
  });
  const c2 = makeSampleCard({
    id: 'c2',
    name: 'Beta Pull Draft',
    category: 'Pull',
    status: 'draft',
    isFavorite: false,
    estimatedDurationMinutes: 45,
  });
  const c3 = makeSampleCard({
    id: 'c3',
    name: 'Gamma Legs Archived',
    category: 'Legs',
    status: 'archived',
    isFavorite: false,
    estimatedDurationMinutes: 20,
  });

  assert.equal(filterAndSortWorkoutCards([c1, c2, c3], { status: 'active' }).length, 1);
  assert.equal(filterAndSortWorkoutCards([c1, c2, c3], { status: 'draft' }).length, 1);
  assert.equal(filterAndSortWorkoutCards([c1, c2, c3], { status: 'archived' }).length, 1);
  assert.equal(filterAndSortWorkoutCards([c1, c2, c3], { status: 'favorites' }).length, 1);
  assert.equal(
    filterAndSortWorkoutCards([c1, c2, c3], { status: 'all', search: 'gamma' })[0]?.id,
    'c3'
  );
  assert.equal(
    filterAndSortWorkoutCards([c1, c2, c3], { status: 'all', sortBy: 'duration' })[0]?.id,
    'c2'
  );

  const converted = workoutConfigToCardDraft({
    id: 'w1',
    workoutName: 'Converted Routine',
    category: 'Upper',
    machineId: c1.exercises[0].machineId,
    exercises: c1.exercises,
    pins: c1.exercises[0].pins,
    createdAt: '2026-11-20T00:00:00.000Z',
  });
  assert.equal(converted.name, 'Converted Routine');
  assert.equal(converted.status, 'active');
  assert.equal(converted.version, 1);
});
