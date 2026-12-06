import {
  SessionCardSnapshot,
  SessionCompletionSummary,
  WorkoutCard,
  WorkoutCardComparison,
  WorkoutCardStatus,
  WorkoutCategory,
  WorkoutConfig,
  WorkoutExerciseConfig,
  WorkoutHistoryExerciseSummary,
  WorkoutSession,
  WorkoutSessionRecord,
  WorkoutValidationResult,
} from '../types';
import {
  computeWorkoutSummary,
  normalizeWorkoutExercises,
  validateWorkoutConfiguration,
} from './workoutValidation';

export type CardStatusFilter = 'all' | 'active' | 'draft' | 'archived' | 'favorites';
export type CardSortOption = 'recent' | 'name' | 'duration' | 'lastPerformed';

export interface CardValidationResult extends WorkoutValidationResult {
  descriptionError?: string;
  notesErrors: Record<string, string>;
}

export const MAX_CARD_DESCRIPTION_LENGTH = 300;
export const MAX_EXERCISE_NOTES_LENGTH = 240;

export function estimateCardDurationMinutes(exercises: WorkoutExerciseConfig[]): number {
  if (!exercises || exercises.length === 0) return 0;

  let totalSeconds = 0;
  exercises.forEach((ex, exIdx) => {
    const enabledCount = ex.pins.filter((p) => p.enabled).length;
    if (enabledCount === 0) return;

    // ~45 seconds average work + setup per enabled pin set
    totalSeconds += enabledCount * 45;

    // Rest between sets within an exercise
    const rest = Number.isFinite(ex.restSeconds) ? Math.max(0, ex.restSeconds) : 90;
    totalSeconds += Math.max(0, enabledCount - 1) * rest;

    // Machine transition + rest between exercises
    if (exIdx < exercises.length - 1) {
      totalSeconds += Math.max(60, rest);
    }
  });

  return Math.max(5, Math.min(240, Math.round(totalSeconds / 60)));
}

export function cardToWorkoutConfig(card: WorkoutCard): WorkoutConfig {
  const first = card.exercises[0];
  return {
    id: card.id,
    workoutName: card.name,
    category: card.category,
    isDraft: card.status === 'draft',
    machineId: first?.machineId ?? 'lat-pulldown',
    exercises: card.exercises,
    pins: first?.pins ?? [
      { pinNumber: 1, enabled: true, weightKg: 20, targetReps: 8 },
      { pinNumber: 2, enabled: false, weightKg: 25, targetReps: 8 },
      { pinNumber: 3, enabled: false, weightKg: 30, targetReps: 6 },
      { pinNumber: 4, enabled: false, weightKg: 35, targetReps: 6 },
    ],
    createdAt: card.createdAt,
  };
}

export function workoutConfigToCardDraft(
  config: WorkoutConfig,
  options?: {
    cardId?: string;
    description?: string;
    status?: WorkoutCardStatus;
    isFavorite?: boolean;
  }
): WorkoutCard {
  const exercises = normalizeWorkoutExercises(config).map((ex) => ({
    ...ex,
    notes: ex.notes ? ex.notes.slice(0, MAX_EXERCISE_NOTES_LENGTH) : undefined,
    pins: ex.pins.map((p) => ({ ...p })) as WorkoutExerciseConfig['pins'],
  }));

  const nowIso = new Date().toISOString();
  const status: WorkoutCardStatus =
    options?.status ?? (config.isDraft ? 'draft' : 'active');

  return {
    id: options?.cardId ?? '',
    name: config.workoutName.trim().slice(0, 60),
    description: (options?.description ?? '').trim().slice(0, MAX_CARD_DESCRIPTION_LENGTH),
    category: config.category ?? exercises[0]?.targetMuscleGroup ?? 'Full Body',
    exercises,
    estimatedDurationMinutes: estimateCardDurationMinutes(exercises),
    status,
    isFavorite: Boolean(options?.isFavorite),
    version: 1,
    lastPerformedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function validateWorkoutCard(card: WorkoutCard): CardValidationResult {
  const baseValidation = validateWorkoutConfiguration(cardToWorkoutConfig(card));
  let descriptionError: string | undefined;
  const notesErrors: Record<string, string> = {};

  if (card.description.trim().length > MAX_CARD_DESCRIPTION_LENGTH) {
    descriptionError = `Description cannot exceed ${MAX_CARD_DESCRIPTION_LENGTH} characters.`;
  }

  let hasNotesError = false;
  for (const ex of card.exercises) {
    if (ex.notes && ex.notes.trim().length > MAX_EXERCISE_NOTES_LENGTH) {
      notesErrors[ex.id] = `Notes cannot exceed ${MAX_EXERCISE_NOTES_LENGTH} characters.`;
      hasNotesError = true;
    }
  }

  const isDraft = card.status === 'draft';
  const draftValid =
    card.name.trim().length >= 2 &&
    card.name.trim().length <= 60 &&
    !descriptionError &&
    !hasNotesError &&
    card.exercises.length >= 1;

  return {
    ...baseValidation,
    valid: isDraft
      ? draftValid
      : baseValidation.valid && !descriptionError && !hasNotesError,
    descriptionError,
    notesErrors,
  };
}

export function buildImmutableCardSnapshot(
  card: WorkoutCard,
  capturedAt = new Date().toISOString()
): SessionCardSnapshot {
  const clonedExercises: WorkoutExerciseConfig[] = card.exercises.map((ex) => ({
    id: ex.id,
    exerciseId: ex.exerciseId,
    exerciseName: ex.exerciseName,
    machineId: ex.machineId,
    machineName: ex.machineName,
    targetMuscleGroup: ex.targetMuscleGroup,
    restSeconds: ex.restSeconds,
    ...(ex.notes && ex.notes.trim()
      ? { notes: ex.notes.trim().slice(0, MAX_EXERCISE_NOTES_LENGTH) }
      : {}),
    pins: ex.pins.map((p) => ({ ...p })) as WorkoutExerciseConfig['pins'],
  }));

  return {
    cardId: card.id,
    version: Math.max(1, Math.floor(card.version || 1)),
    name: card.name.trim(),
    description: card.description.trim(),
    category: card.category,
    estimatedDurationMinutes:
      card.estimatedDurationMinutes > 0
        ? card.estimatedDurationMinutes
        : estimateCardDurationMinutes(clonedExercises),
    exercises: clonedExercises,
    capturedAt,
  };
}

export function getCardSummaryStats(card: WorkoutCard) {
  const summary = computeWorkoutSummary(cardToWorkoutConfig(card));
  return {
    exerciseCount: card.exercises.length,
    totalSets: summary.enabledPinCount,
    totalTargetReps: summary.totalReps,
    plannedVolumeKg: summary.totalVolumeKg,
    minWeightKg: summary.minWeightKg,
    maxWeightKg: summary.maxWeightKg,
    estimatedDurationMinutes:
      card.estimatedDurationMinutes > 0
        ? card.estimatedDurationMinutes
        : estimateCardDurationMinutes(card.exercises),
  };
}

export function filterAndSortWorkoutCards(
  cards: WorkoutCard[],
  filters: {
    search?: string;
    category?: 'All' | WorkoutCategory;
    status?: CardStatusFilter;
    sortBy?: CardSortOption;
  }
): WorkoutCard[] {
  const searchLower = (filters.search ?? '').trim().toLowerCase();
  const category = filters.category ?? 'All';
  const status = filters.status ?? 'active';
  const sortBy = filters.sortBy ?? 'recent';

  const filtered = cards.filter((card) => {
    if (status === 'favorites') {
      if (!card.isFavorite || card.status === 'archived') return false;
    } else if (status !== 'all') {
      if (card.status !== status) return false;
    }

    if (category !== 'All' && card.category !== category) {
      return false;
    }

    if (searchLower) {
      const haystacks = [
        card.name,
        card.description,
        card.category,
        ...card.exercises.map((e) => `${e.exerciseName} ${e.machineName}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystacks.includes(searchLower)) {
        return false;
      }
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    // Favorites float first on recent sort within same status unless explicit sort chosen
    if (sortBy === 'name') {
      return a.name.localeCompare(b.name);
    }
    if (sortBy === 'duration') {
      return b.estimatedDurationMinutes - a.estimatedDurationMinutes;
    }
    if (sortBy === 'lastPerformed') {
      const aTime = a.lastPerformedAt ? new Date(a.lastPerformedAt).getTime() : 0;
      const bTime = b.lastPerformedAt ? new Date(b.lastPerformedAt).getTime() : 0;
      if (bTime !== aTime) return bTime - aTime;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    }
    // 'recent'
    if (a.isFavorite !== b.isFavorite && status !== 'archived') {
      return a.isFavorite ? -1 : 1;
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

export function findPreviousCardSession(
  history: WorkoutSessionRecord[],
  cardId: string | null | undefined,
  excludeSessionId?: string
): WorkoutSessionRecord | null {
  if (!cardId) return null;
  const matches = history
    .filter(
      (rec) =>
        rec.sourceCardId === cardId &&
        rec.id !== excludeSessionId &&
        rec.sessionId !== excludeSessionId
    )
    .sort(
      (a, b) =>
        new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
    );
  return matches[0] ?? null;
}

export function computeSessionCompletionSummary(params: {
  completedSession: WorkoutSession;
  historyId: string;
  exerciseSummaries: WorkoutHistoryExerciseSummary[];
  previousCardSession: WorkoutSessionRecord | null;
  newPersonalRecordsCount: number;
  improvedPrExerciseIds?: string[];
}): SessionCompletionSummary {
  const {
    completedSession,
    historyId,
    exerciseSummaries,
    previousCardSession,
    newPersonalRecordsCount,
    improvedPrExerciseIds = [],
  } = params;

  let completedSetsCount = 0;
  let skippedSetsCount = 0;
  let incompleteSetsCount = 0;

  for (const ex of completedSession.exercises) {
    for (const s of ex.sets) {
      if (s.completed && (s.actualReps ?? 0) > 0 && (s.actualWeightKg ?? 0) > 0) {
        completedSetsCount += 1;
      } else if (s.skipped) {
        skippedSetsCount += 1;
      } else {
        incompleteSetsCount += 1;
      }
    }
  }

  let previousComparison: WorkoutCardComparison | null = null;
  if (previousCardSession) {
    previousComparison = {
      previousSessionId: previousCardSession.id,
      previousCompletedAt: previousCardSession.completedAt,
      volumeDeltaKg:
        Math.round((completedSession.totalVolumeKg - previousCardSession.totalVolumeKg) * 10) /
        10,
      repsDelta: completedSession.totalReps - previousCardSession.totalReps,
      durationDeltaSeconds:
        completedSession.accumulatedActiveSeconds - previousCardSession.durationSeconds,
      maxWeightDeltaKg:
        Math.round((completedSession.maxWeightKg - previousCardSession.maxWeightKg) * 10) / 10,
      completedSetsDelta: completedSetsCount - previousCardSession.completedSetsCount,
    };
  }

  return {
    sessionId: completedSession.id,
    historyId,
    workoutName: completedSession.workoutName,
    sourceCardId: completedSession.sourceCardId ?? null,
    sourceCardVersion: completedSession.sourceCardVersion ?? null,
    sourceCardName: completedSession.sourceCardName ?? null,
    executionMode: completedSession.executionMode,
    completedAt: completedSession.completedAt ?? new Date().toISOString(),
    durationSeconds: completedSession.accumulatedActiveSeconds,
    totalPlannedSets: completedSession.totalPlannedSets,
    completedSetsCount,
    skippedSetsCount,
    incompleteSetsCount,
    totalReps: completedSession.totalReps,
    totalVolumeKg: completedSession.totalVolumeKg,
    maxWeightKg: completedSession.maxWeightKg,
    completedExercises: exerciseSummaries,
    newPersonalRecordsCount,
    improvedPrExerciseIds,
    previousComparison,
  };
}
