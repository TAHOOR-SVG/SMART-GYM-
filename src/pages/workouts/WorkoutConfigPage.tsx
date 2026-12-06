import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Copy,
  Layers,
  Play,
  Plus,
  PlusCircle,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { Input } from '../../components/common/Input';
import { LoadingState } from '../../components/common/LoadingState';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { PinConfigurator } from '../../components/workouts/PinConfigurator';
import { WorkoutSequencePreview } from '../../components/workouts/WorkoutSequencePreview';
import {
  EXERCISE_CATALOGUE,
  getDefaultExerciseForMachine,
  getExerciseById,
} from '../../constants/exercises';
import { DEFAULT_LAT_PULLDOWN_PINS, getMachineById } from '../../constants/machines';
import { useAppState } from '../../hooks/useAppState';
import {
  SelectorPinConfig,
  WorkoutCategory,
  WorkoutConfig,
  WorkoutExerciseConfig,
} from '../../types';
import { MAX_EXERCISE_NOTES_LENGTH } from '../../utils/workoutCards';
import {
  buildWorkoutExerciseFromCatalogue,
  computeWorkoutSummary,
  formatWeight,
  normalizeWorkoutExercises,
  validateWorkoutConfiguration,
} from '../../utils/workoutValidation';

const WORKOUT_CATEGORIES: ReadonlyArray<WorkoutCategory> = [
  'Full Body',
  'Push',
  'Pull',
  'Upper',
  'Lower',
  'Back',
  'Chest',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Legs',
  'Core',
  'Custom',
];

function createDraftForExercise(exerciseId: string): WorkoutConfig {
  const exercise = getExerciseById(exerciseId) ?? EXERCISE_CATALOGUE[0];
  const item = buildWorkoutExerciseFromCatalogue(exercise);
  return {
    id: '',
    workoutName: `${exercise.name} Routine`.slice(0, 60),
    category: exercise.category,
    isDraft: false,
    machineId: exercise.machineId,
    exercises: [item],
    pins: item.pins,
    createdAt: new Date().toISOString(),
  };
}

function hydrateDraft(source: WorkoutConfig): WorkoutConfig {
  const exercises = normalizeWorkoutExercises(source);
  return {
    ...source,
    category: source.category ?? exercises[0]?.targetMuscleGroup ?? 'Back',
    isDraft: Boolean(source.isDraft),
    exercises,
    pins: exercises[0]?.pins ?? source.pins,
  };
}

export default function WorkoutConfigPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    activeWorkoutConfig,
    savedConfigs,
    workoutsLoading,
    workoutsMutating,
    workoutsError,
    createSavedWorkout,
    updateSavedWorkout,
    duplicateSavedWorkoutByConfig,
    deleteSavedWorkoutById,
    setActiveWorkoutConfig,
    createCardFromWorkout,
    cardsMutating,
    activeSession,
    startWorkoutSession,
    sessionMutating,
    settings,
    pushToast,
  } = useAppState();

  const [draft, setDraft] = useState<WorkoutConfig>(() => {
    const paramExercise = searchParams.get('exercise');
    if (paramExercise && getExerciseById(paramExercise)) {
      return createDraftForExercise(paramExercise);
    }
    const paramMachine = searchParams.get('machine');
    if (paramMachine && getMachineById(paramMachine)) {
      return createDraftForExercise(getDefaultExerciseForMachine(paramMachine).id);
    }
    if (activeWorkoutConfig) {
      return hydrateDraft(activeWorkoutConfig);
    }
    return createDraftForExercise('ex-lat-pulldown-wide');
  });

  const [selectedAddExerciseId, setSelectedAddExerciseId] = useState<string>(
    EXERCISE_CATALOGUE[1]?.id ?? EXERCISE_CATALOGUE[0].id
  );
  const [submittedOnce, setSubmittedOnce] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WorkoutConfig | null>(null);

  const isEditingSaved = useMemo(
    () => Boolean(draft.id && savedConfigs.some((w) => w.id === draft.id)),
    [draft.id, savedConfigs]
  );

  useEffect(() => {
    const paramExercise = searchParams.get('exercise');
    const paramMachine = searchParams.get('machine');
    if (paramExercise && getExerciseById(paramExercise)) {
      setDraft(createDraftForExercise(paramExercise));
      setSubmittedOnce(false);
      return;
    }
    if (paramMachine && getMachineById(paramMachine)) {
      const def = getDefaultExerciseForMachine(paramMachine);
      setDraft(createDraftForExercise(def.id));
      setSubmittedOnce(false);
    }
  }, [searchParams]);

  const exercises = useMemo(() => normalizeWorkoutExercises(draft), [draft]);
  const primaryMachine = useMemo(
    () => getMachineById(exercises[0]?.machineId ?? draft.machineId),
    [exercises, draft.machineId]
  );

  const normalizedDraft = useMemo<WorkoutConfig>(
    () => ({
      ...draft,
      exercises,
      machineId: exercises[0]?.machineId ?? draft.machineId,
      pins: exercises[0]?.pins ?? draft.pins,
    }),
    [draft, exercises]
  );

  const validation = useMemo(
    () => validateWorkoutConfiguration(normalizedDraft, primaryMachine),
    [normalizedDraft, primaryMachine]
  );

  const summary = useMemo(() => computeWorkoutSummary(normalizedDraft), [normalizedDraft]);

  const addedExerciseIds = useMemo(
    () => new Set(exercises.map((e) => e.exerciseId)),
    [exercises]
  );

  const availableToAdd = useMemo(
    () => EXERCISE_CATALOGUE.filter((e) => !addedExerciseIds.has(e.id)),
    [addedExerciseIds]
  );

  useEffect(() => {
    if (availableToAdd.length > 0 && addedExerciseIds.has(selectedAddExerciseId)) {
      setSelectedAddExerciseId(availableToAdd[0].id);
    }
  }, [availableToAdd, addedExerciseIds, selectedAddExerciseId]);

  const updateExercisesList = (nextExercises: WorkoutExerciseConfig[]) => {
    const first = nextExercises[0];
    setDraft((prev) => ({
      ...prev,
      exercises: nextExercises,
      machineId: first?.machineId ?? prev.machineId,
      pins: first?.pins ?? prev.pins,
    }));
  };

  const handleAddExercise = () => {
    const target = getExerciseById(selectedAddExerciseId);
    if (!target) return;
    if (addedExerciseIds.has(target.id)) {
      pushToast({
        title: 'Duplicate exercise blocked',
        description: `"${target.name}" is already in this workout.`,
        variant: 'warning',
      });
      return;
    }
    const newItem = buildWorkoutExerciseFromCatalogue(target);
    const nextList = [...exercises, newItem];
    updateExercisesList(nextList);
    if (nextList.length > 1 && draft.category && !['Full Body', 'Push', 'Pull', 'Upper', 'Lower', 'Custom'].includes(draft.category)) {
      setDraft((prev) => ({ ...prev, category: 'Full Body' }));
    }
  };

  const handleRemoveExercise = (itemId: string) => {
    if (exercises.length <= 1) {
      pushToast({
        title: 'At least one exercise required',
        description: 'A workout configuration must contain at least one exercise.',
        variant: 'warning',
      });
      return;
    }
    updateExercisesList(exercises.filter((e) => e.id !== itemId));
  };

  const handleMoveExercise = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= exercises.length) return;
    const copy = [...exercises];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    updateExercisesList(copy);
  };

  const handleExercisePinChange = (itemId: string, updatedPin: SelectorPinConfig) => {
    const next = exercises.map((ex) => {
      if (ex.id !== itemId) return ex;
      const nextPins = [...ex.pins] as WorkoutExerciseConfig['pins'];
      nextPins[updatedPin.pinNumber - 1] = updatedPin;
      return { ...ex, pins: nextPins };
    });
    updateExercisesList(next);
  };

  const handleExerciseRestChange = (itemId: string, restSeconds: number) => {
    const safeRest = Number.isFinite(restSeconds) ? Math.min(600, Math.max(0, Math.round(restSeconds))) : 90;
    const next = exercises.map((ex) =>
      ex.id === itemId ? { ...ex, restSeconds: safeRest } : ex
    );
    updateExercisesList(next);
  };

  const handleExerciseNotesChange = (itemId: string, notes: string) => {
    const trimmed = notes.slice(0, MAX_EXERCISE_NOTES_LENGTH);
    const next = exercises.map((ex) =>
      ex.id === itemId ? { ...ex, notes: trimmed } : ex
    );
    updateExercisesList(next);
  };

  const handleLoadExample = () => {
    const base = getExerciseById('ex-lat-pulldown-wide') ?? EXERCISE_CATALOGUE[0];
    const second = getExerciseById('ex-seated-cable-row') ?? EXERCISE_CATALOGUE[1];
    const firstItem: WorkoutExerciseConfig = {
      ...buildWorkoutExerciseFromCatalogue(base, 'preset-1'),
      pins: DEFAULT_LAT_PULLDOWN_PINS,
    };
    const secondItem = buildWorkoutExerciseFromCatalogue(second, 'preset-2');

    setDraft({
      id: isEditingSaved ? draft.id : '',
      workoutName: 'Back Strength Pyramid',
      category: 'Pull',
      isDraft: false,
      machineId: firstItem.machineId,
      exercises: [firstItem, secondItem],
      pins: firstItem.pins,
      createdAt: new Date().toISOString(),
    });
    setSubmittedOnce(false);
    pushToast({
      title: 'Multi-exercise preset loaded',
      description: 'Loaded Wide-Grip Lat Pulldown + Seated Row with 4-pin pyramids.',
      variant: 'info',
    });
  };

  const handleStartNewDraft = () => {
    setDraft(createDraftForExercise('ex-lat-pulldown-wide'));
    setSubmittedOnce(false);
  };

  const handlePersistDraft = async (asDraft = Boolean(draft.isDraft)): Promise<WorkoutConfig | null> => {
    setSubmittedOnce(true);
    const payloadToSave: WorkoutConfig = {
      ...normalizedDraft,
      isDraft: asDraft,
    };

    if (!asDraft && !validation.valid) {
      pushToast({
        title: 'Invalid workout configuration',
        description: 'Resolve highlighted name, exercise, or pin validation errors before saving.',
        variant: 'error',
      });
      return null;
    }

    if (asDraft && payloadToSave.workoutName.trim().length < 2) {
      pushToast({
        title: 'Draft name required',
        description: 'Enter at least 2 characters for the draft workout name.',
        variant: 'error',
      });
      return null;
    }

    try {
      const saved = isEditingSaved
        ? await updateSavedWorkout(payloadToSave)
        : await createSavedWorkout(payloadToSave);
      setDraft(hydrateDraft(saved));
      pushToast({
        title: asDraft
          ? 'Draft saved'
          : isEditingSaved
            ? 'Workout updated'
            : 'Workout saved',
        description: `"${saved.workoutName}" synced to Firestore.`,
        variant: 'success',
      });
      return saved;
    } catch (err) {
      pushToast({
        title: 'Failed to save workout',
        description: err instanceof Error ? err.message : 'Unable to save workout to Firestore.',
        variant: 'error',
      });
      return null;
    }
  };

  const handleSaveAsWorkoutCard = async () => {
    if (cardsMutating) return;
    setSubmittedOnce(true);
    if (!validation.valid) {
      pushToast({
        title: 'Resolve validation errors first',
        description: 'Ensure workout name and enabled selector pins are valid before creating a card.',
        variant: 'error',
      });
      return;
    }
    try {
      const created = await createCardFromWorkout(normalizedDraft, {
        status: normalizedDraft.isDraft ? 'draft' : 'active',
      });
      pushToast({
        title: 'Saved to My Workout Cards',
        description: `"${created.name}" is now available in My Workout Cards.`,
        variant: 'success',
      });
      navigate('/cards');
    } catch (err) {
      pushToast({
        title: 'Unable to create Workout Card',
        description: err instanceof Error ? err.message : 'Could not save Workout Card.',
        variant: 'error',
      });
    }
  };

  const handleSaveAndStartSession = async () => {
    if (workoutsMutating || sessionMutating) return;
    if (activeSession) {
      pushToast({
        title: 'Active session already running',
        description: `Finish or cancel "${activeSession.workoutName}" before starting another workout.`,
        variant: 'warning',
      });
      navigate('/live-workout');
      return;
    }
    const saved = await handlePersistDraft(false);
    if (!saved) return;
    try {
      await startWorkoutSession({ workout: saved });
      navigate('/live-workout');
    } catch (err) {
      pushToast({
        title: 'Unable to start session',
        description: err instanceof Error ? err.message : 'Could not initialize workout session.',
        variant: 'error',
      });
    }
  };

  const handleDuplicate = async (source: WorkoutConfig) => {
    if (workoutsMutating) return;
    try {
      const copy = await duplicateSavedWorkoutByConfig(source);
      setDraft(hydrateDraft(copy));
      pushToast({
        title: 'Workout duplicated',
        description: `Created "${copy.workoutName}" in your saved workouts.`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Duplicate failed',
        description: err instanceof Error ? err.message : 'Unable to duplicate workout.',
        variant: 'error',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || workoutsMutating) return;
    const target = deleteTarget;
    try {
      await deleteSavedWorkoutById(target.id);
      if (draft.id === target.id) {
        setDraft(createDraftForExercise('ex-lat-pulldown-wide'));
      }
      setDeleteTarget(null);
      pushToast({
        title: 'Workout deleted',
        description: `"${target.workoutName}" was removed from Firestore.`,
        variant: 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete workout.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Multi-Exercise Workout Builder"
        subtitle="Combine exercises, configure rest timers and four independent selector pins, and save workouts or drafts to Firestore."
        actions={
          <>
            {isEditingSaved && (
              <Button variant="secondary" size="sm" onClick={handleStartNewDraft}>
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                New Workout
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={handleLoadExample}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Load Back Pull Preset
            </Button>
          </>
        }
      />

      {workoutsError && <ErrorState title="Firestore Workout Sync Error" message={workoutsError} />}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Workout Metadata + Multi-Exercise Cards */}
        <div className="xl:col-span-8 space-y-6">
          <Card padding="lg" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                {isEditingSaved ? 'Edit Saved Workout' : 'Build Workout Routine'}
              </h2>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--sg-text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(draft.isDraft)}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, isDraft: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#E63946] cursor-pointer"
                />
                <span>Mark as Draft</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Workout Name"
                value={draft.workoutName}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, workoutName: e.target.value }))
                }
                placeholder="e.g., Push Hypertrophy A"
                error={
                  submittedOnce || draft.workoutName.trim().length < 2
                    ? validation.workoutNameError
                    : undefined
                }
              />

              <div className="space-y-1.5">
                <label
                  htmlFor="workout-category-select"
                  className="block text-sm font-medium text-[var(--sg-text-primary)]"
                >
                  Workout Category / Focus
                </label>
                <select
                  id="workout-category-select"
                  value={draft.category ?? 'Full Body'}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      category: e.target.value as WorkoutCategory,
                    }))
                  }
                  className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3.5 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
                >
                  {WORKOUT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Add Exercise Bar */}
            <div className="pt-4 border-t border-[var(--sg-border)] flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1 space-y-1.5">
                <label
                  htmlFor="add-exercise-select"
                  className="block text-xs font-medium text-[var(--sg-text-secondary)]"
                >
                  Add Exercise to Workout ({availableToAdd.length} available)
                </label>
                <select
                  id="add-exercise-select"
                  value={selectedAddExerciseId}
                  onChange={(e) => setSelectedAddExerciseId(e.target.value)}
                  disabled={availableToAdd.length === 0}
                  className="w-full min-h-[42px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946] disabled:opacity-50"
                >
                  {availableToAdd.length === 0 ? (
                    <option value="">All catalogue exercises added</option>
                  ) : (
                    availableToAdd.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name} ({ex.category} · {ex.machineName})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <Button
                variant="secondary"
                size="md"
                disabled={availableToAdd.length === 0}
                onClick={handleAddExercise}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Exercise
              </Button>
            </div>

            {validation.generalError && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-3 flex items-center gap-2.5 text-xs text-red-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
                <span>{validation.generalError}</span>
              </div>
            )}
          </Card>

          {/* Exercise Sections */}
          <div className="space-y-6">
            {exercises.map((item, idx) => {
              const machine = getMachineById(item.machineId);
              const exValidation = validation.exerciseErrors?.[item.id];
              return (
                <Card key={item.id} padding="lg" className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--sg-border)]">
                    <div>
                      <p className="text-xs font-medium text-[#E63946]">
                        Exercise {idx + 1} of {exercises.length} · {item.targetMuscleGroup}
                      </p>
                      <h3 className="text-lg font-bold text-[var(--sg-text-primary)]">
                        {item.exerciseName}
                      </h3>
                      <p className="text-xs text-[var(--sg-text-secondary)]">
                        Station: {item.machineName}
                        {machine
                          ? ` · ${formatWeight(machine.minWeightKg, settings.unit)}–${formatWeight(machine.maxWeightKg, settings.unit)}`
                          : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1.5 mr-1">
                        <label
                          htmlFor={`rest-${item.id}`}
                          className="text-xs text-[var(--sg-text-secondary)]"
                        >
                          Rest (s):
                        </label>
                        <input
                          id={`rest-${item.id}`}
                          type="number"
                          min={0}
                          max={600}
                          step={15}
                          value={item.restSeconds}
                          onChange={(e) =>
                            handleExerciseRestChange(item.id, Number(e.target.value))
                          }
                          className="w-20 min-h-[38px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-2.5 text-center text-xs font-mono tabular-nums text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveExercise(idx, -1)}
                        aria-label={`Move ${item.exerciseName} up`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        disabled={idx === exercises.length - 1}
                        onClick={() => handleMoveExercise(idx, 1)}
                        aria-label={`Move ${item.exerciseName} down`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        disabled={exercises.length <= 1}
                        onClick={() => handleRemoveExercise(item.id)}
                        aria-label={`Remove ${item.exerciseName}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] text-[var(--sg-text-secondary)] hover:text-red-400 disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {(exValidation?.exerciseError ||
                    exValidation?.restError ||
                    exValidation?.generalError) && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-500/40 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-300"
                    >
                      {exValidation.exerciseError ||
                        exValidation.restError ||
                        exValidation.generalError}
                    </div>
                  )}

                  <div className="space-y-1">
                    <label
                      htmlFor={`notes-${item.id}`}
                      className="block text-xs font-medium text-[var(--sg-text-secondary)]"
                    >
                      Exercise Notes (Optional · max {MAX_EXERCISE_NOTES_LENGTH} chars)
                    </label>
                    <input
                      id={`notes-${item.id}`}
                      type="text"
                      maxLength={MAX_EXERCISE_NOTES_LENGTH}
                      value={item.notes ?? ''}
                      onChange={(e) => handleExerciseNotesChange(item.id, e.target.value)}
                      placeholder="e.g., Control 2-second negative, keep elbows tucked"
                      className="w-full min-h-[40px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-xs text-[var(--sg-text-primary)] placeholder:text-[var(--sg-text-secondary)]/60 focus:outline-none focus:border-[#E63946]"
                    />
                  </div>

                  {machine && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {item.pins.map((pin) => (
                        <PinConfigurator
                          key={`${item.id}-pin-${pin.pinNumber}`}
                          pin={pin}
                          machine={machine}
                          unit={settings.unit}
                          error={exValidation?.pinErrors[pin.pinNumber]}
                          onChange={(updatedPin) =>
                            handleExercisePinChange(item.id, updatedPin)
                          }
                        />
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </div>

        {/* Right Column: Sequence Review, Actions & Saved Workouts */}
        <div className="xl:col-span-4 space-y-5 xl:sticky xl:top-24">
          <WorkoutSequencePreview
            config={normalizedDraft}
            machine={primaryMachine}
            summary={summary}
            validation={validation}
            unit={settings.unit}
          />

          <div className="flex flex-col gap-2.5">
            <Button
              variant="primary"
              size="lg"
              fullWidth
              disabled={Boolean(draft.isDraft)}
              loading={workoutsMutating || sessionMutating}
              onClick={handleSaveAndStartSession}
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              {draft.isDraft
                ? 'Uncheck Draft to Start Session'
                : 'Save & Start Manual Session'}
            </Button>
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="secondary"
                size="md"
                loading={workoutsMutating}
                onClick={() => handlePersistDraft(false)}
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {isEditingSaved ? 'Update' : 'Save Routine'}
              </Button>
              <Button
                variant="outline"
                size="md"
                loading={workoutsMutating}
                onClick={() => handlePersistDraft(true)}
              >
                Save Draft
              </Button>
            </div>
            <Button
              variant="secondary"
              size="md"
              fullWidth
              loading={cardsMutating}
              onClick={() => void handleSaveAsWorkoutCard()}
            >
              <Layers className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
              Save as Workout Card
            </Button>
          </div>

          <Card padding="md" className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--sg-text-secondary)] uppercase tracking-wider">
                Your Saved Workouts
              </h3>
              <span className="text-xs font-mono tabular-nums text-[var(--sg-text-secondary)]">
                {savedConfigs.length}
              </span>
            </div>

            {workoutsLoading ? (
              <LoadingState rows={2} label="Loading saved workouts" />
            ) : savedConfigs.length === 0 ? (
              <EmptyState
                icon={SlidersHorizontal}
                title="No saved workouts yet"
                description="Save this multi-exercise workout to access it across sessions and plans."
              />
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {savedConfigs.map((item) => {
                  const exList = normalizeWorkoutExercises(item);
                  const isSelected = draft.id === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-[#E63946]/15 border-[#E63946]'
                          : 'bg-[var(--sg-bg-secondary)] border-[var(--sg-border)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const hydrated = hydrateDraft(item);
                          setDraft(hydrated);
                          setActiveWorkoutConfig(hydrated);
                          setSubmittedOnce(false);
                        }}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-medium text-[var(--sg-text-primary)] truncate">
                            {item.workoutName}
                          </p>
                          {item.isDraft && (
                            <span className="text-[10px] font-semibold uppercase text-amber-400">
                              Draft
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--sg-text-secondary)] truncate">
                          {exList.length} {exList.length === 1 ? 'exercise' : 'exercises'} ·{' '}
                          {computeWorkoutSummary(item).enabledPinCount} sets
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDuplicate(item)}
                          aria-label={`Duplicate ${item.workoutName}`}
                          title="Duplicate workout"
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)] transition-colors cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`Delete ${item.workoutName}`}
                          title="Delete workout"
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md text-[var(--sg-text-secondary)] hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Saved Workout?"
        description="This permanently removes the workout configuration from Firestore."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={workoutsMutating}
              onClick={handleConfirmDelete}
            >
              Delete Workout
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--sg-text-secondary)]">
          Are you sure you want to delete{' '}
          <span className="font-semibold text-[var(--sg-text-primary)]">
            {deleteTarget?.workoutName}
          </span>
          ?
        </p>
      </Modal>
    </div>
  );
}
