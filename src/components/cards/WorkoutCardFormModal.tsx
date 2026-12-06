import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, Plus, Star, Trash2 } from 'lucide-react';
import { EXERCISE_CATALOGUE, getExerciseById } from '../../constants/exercises';
import { getMachineById } from '../../constants/machines';
import {
  SelectorPinConfig,
  WeightUnit,
  WorkoutCard,
  WorkoutCardStatus,
  WorkoutCategory,
  WorkoutExerciseConfig,
} from '../../types';
import {
  estimateCardDurationMinutes,
  getCardSummaryStats,
  MAX_CARD_DESCRIPTION_LENGTH,
  MAX_EXERCISE_NOTES_LENGTH,
  validateWorkoutCard,
} from '../../utils/workoutCards';
import { buildWorkoutExerciseFromCatalogue, formatWeight } from '../../utils/workoutValidation';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { Modal } from '../common/Modal';
import { PinConfigurator } from '../workouts/PinConfigurator';

const CARD_CATEGORIES: ReadonlyArray<WorkoutCategory> = [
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

function createEmptyCardDraft(): WorkoutCard {
  const defaultEx = getExerciseById('ex-lat-pulldown-wide') ?? EXERCISE_CATALOGUE[0];
  const exerciseItem = buildWorkoutExerciseFromCatalogue(defaultEx);
  const nowIso = new Date().toISOString();
  return {
    id: '',
    name: '',
    description: '',
    category: 'Pull',
    exercises: [exerciseItem],
    estimatedDurationMinutes: estimateCardDurationMinutes([exerciseItem]),
    status: 'active',
    isFavorite: false,
    version: 1,
    lastPerformedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

interface WorkoutCardFormModalProps {
  open: boolean;
  initialCard: WorkoutCard | null;
  unit: WeightUnit;
  saving: boolean;
  onClose: () => void;
  onSave: (card: WorkoutCard, isEdit: boolean) => Promise<void>;
}

export function WorkoutCardFormModal({
  open,
  initialCard,
  unit,
  saving,
  onClose,
  onSave,
}: WorkoutCardFormModalProps) {
  const isEdit = Boolean(initialCard && initialCard.id);
  const [draft, setDraft] = useState<WorkoutCard>(() =>
    initialCard
      ? {
          ...initialCard,
          exercises: initialCard.exercises.map((ex) => ({
            ...ex,
            pins: ex.pins.map((p) => ({ ...p })) as WorkoutExerciseConfig['pins'],
          })),
        }
      : createEmptyCardDraft()
  );
  const [selectedAddExerciseId, setSelectedAddExerciseId] = useState<string>(
    EXERCISE_CATALOGUE[1]?.id ?? EXERCISE_CATALOGUE[0].id
  );
  const [submittedOnce, setSubmittedOnce] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSubmittedOnce(false);
    if (initialCard) {
      setDraft({
        ...initialCard,
        exercises: initialCard.exercises.map((ex) => ({
          ...ex,
          pins: ex.pins.map((p) => ({ ...p })) as WorkoutExerciseConfig['pins'],
        })),
      });
    } else {
      setDraft(createEmptyCardDraft());
    }
  }, [open, initialCard]);

  const addedExerciseIds = useMemo(
    () => new Set(draft.exercises.map((ex) => ex.exerciseId)),
    [draft.exercises]
  );

  const availableToAdd = useMemo(
    () => EXERCISE_CATALOGUE.filter((ex) => !addedExerciseIds.has(ex.id)),
    [addedExerciseIds]
  );

  useEffect(() => {
    if (availableToAdd.length > 0 && addedExerciseIds.has(selectedAddExerciseId)) {
      setSelectedAddExerciseId(availableToAdd[0].id);
    }
  }, [availableToAdd, addedExerciseIds, selectedAddExerciseId]);

  const validation = useMemo(() => validateWorkoutCard(draft), [draft]);
  const summaryStats = useMemo(() => getCardSummaryStats(draft), [draft]);

  const updateExercises = (nextExercises: WorkoutExerciseConfig[]) => {
    setDraft((prev) => ({
      ...prev,
      exercises: nextExercises,
      estimatedDurationMinutes: estimateCardDurationMinutes(nextExercises),
    }));
  };

  const handleAddExercise = () => {
    const catalogueEx = getExerciseById(selectedAddExerciseId);
    if (!catalogueEx || addedExerciseIds.has(catalogueEx.id)) return;
    const item = buildWorkoutExerciseFromCatalogue(catalogueEx);
    updateExercises([...draft.exercises, item]);
  };

  const handleMoveExercise = (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= draft.exercises.length) return;
    const copy = [...draft.exercises];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    updateExercises(copy);
  };

  const handleRemoveExercise = (itemId: string) => {
    if (draft.exercises.length <= 1) return;
    updateExercises(draft.exercises.filter((ex) => ex.id !== itemId));
  };

  const handleExerciseRestChange = (itemId: string, restSeconds: number) => {
    const safeRest = Number.isFinite(restSeconds)
      ? Math.min(600, Math.max(0, Math.round(restSeconds)))
      : 90;
    updateExercises(
      draft.exercises.map((ex) =>
        ex.id === itemId ? { ...ex, restSeconds: safeRest } : ex
      )
    );
  };

  const handleExerciseNotesChange = (itemId: string, notes: string) => {
    updateExercises(
      draft.exercises.map((ex) =>
        ex.id === itemId
          ? { ...ex, notes: notes.slice(0, MAX_EXERCISE_NOTES_LENGTH) }
          : ex
      )
    );
  };

  const handleExercisePinChange = (itemId: string, updatedPin: SelectorPinConfig) => {
    updateExercises(
      draft.exercises.map((ex) => {
        if (ex.id !== itemId) return ex;
        const nextPins = [...ex.pins] as WorkoutExerciseConfig['pins'];
        nextPins[updatedPin.pinNumber - 1] = updatedPin;
        return { ...ex, pins: nextPins };
      })
    );
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedOnce(true);
    if (!validation.valid) return;
    await onSave(
      {
        ...draft,
        estimatedDurationMinutes: estimateCardDurationMinutes(draft.exercises),
      },
      isEdit
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={isEdit ? `Edit Workout Card (v${draft.version})` : 'Create Workout Card'}
      description="Configure ordered exercises, selector-pin resistance stacks, rest timers, and coaching cues."
      footer={
        <>
          <div className="mr-auto text-xs text-[var(--sg-text-secondary)] font-mono tabular-nums">
            {summaryStats.exerciseCount}{' '}
            {summaryStats.exerciseCount === 1 ? 'exercise' : 'exercises'} ·{' '}
            {summaryStats.totalSets} sets · ~{summaryStats.estimatedDurationMinutes} min ·{' '}
            {formatWeight(summaryStats.plannedVolumeKg, unit)} planned
          </div>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="workout-card-form"
            variant="primary"
            loading={saving}
          >
            {isEdit ? 'Save Card Changes' : 'Create Workout Card'}
          </Button>
        </>
      }
    >
      <form id="workout-card-form" onSubmit={(e) => void handleSaveSubmit(e)} className="space-y-6">
        {/* Card Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-6">
            <Input
              label="Card Name"
              value={draft.name}
              onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="e.g., Upper Pull Power A"
              maxLength={60}
              error={submittedOnce ? validation.workoutNameError : undefined}
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label
              htmlFor="card-category-select"
              className="block text-sm font-medium text-[var(--sg-text-primary)]"
            >
              Category
            </label>
            <select
              id="card-category-select"
              value={draft.category}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, category: e.target.value as WorkoutCategory }))
              }
              className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
            >
              {CARD_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label
              htmlFor="card-status-select"
              className="block text-sm font-medium text-[var(--sg-text-primary)]"
            >
              Card Status
            </label>
            <select
              id="card-status-select"
              value={draft.status === 'archived' ? 'active' : draft.status}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, status: e.target.value as WorkoutCardStatus }))
              }
              className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
            >
              <option value="active">Active</option>
              <option value="draft">Draft</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-9 space-y-1.5">
            <label
              htmlFor="card-description-input"
              className="block text-sm font-medium text-[var(--sg-text-primary)]"
            >
              Description (Optional)
            </label>
            <textarea
              id="card-description-input"
              rows={2}
              maxLength={MAX_CARD_DESCRIPTION_LENGTH}
              value={draft.description}
              onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Primary focus, tempo rules, or warmup progression notes..."
              className="w-full rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3.5 py-2.5 text-sm text-[var(--sg-text-primary)] placeholder:text-[var(--sg-text-secondary)]/60 focus:outline-none focus:border-[#E63946]"
            />
            {submittedOnce && validation.descriptionError && (
              <p role="alert" className="text-xs text-red-400">
                {validation.descriptionError}
              </p>
            )}
          </div>

          <div className="md:col-span-3 md:pt-7">
            <button
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, isFavorite: !prev.isFavorite }))}
              aria-pressed={draft.isFavorite}
              className={`w-full min-h-[44px] rounded-lg border px-3 flex items-center justify-center gap-2 text-sm font-medium transition-colors cursor-pointer ${
                draft.isFavorite
                  ? 'bg-[#E63946]/15 border-[#E63946] text-[#E63946]'
                  : 'bg-[var(--sg-bg-secondary)] border-[var(--sg-border)] text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)]'
              }`}
            >
              <Star
                className="h-4 w-4"
                fill={draft.isFavorite ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              {draft.isFavorite ? 'Favorited' : 'Mark Favorite'}
            </button>
          </div>
        </div>

        {/* Add Exercise Bar */}
        <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-4 flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 space-y-1.5">
            <label
              htmlFor="card-add-exercise-select"
              className="block text-xs font-medium text-[var(--sg-text-secondary)]"
            >
              Add Exercise from Library ({availableToAdd.length} remaining)
            </label>
            <select
              id="card-add-exercise-select"
              value={selectedAddExerciseId}
              onChange={(e) => setSelectedAddExerciseId(e.target.value)}
              disabled={availableToAdd.length === 0}
              className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-card)] border border-[var(--sg-border)] px-3 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946] disabled:opacity-50"
            >
              {availableToAdd.length === 0 ? (
                <option value="">All library exercises added</option>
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
            type="button"
            variant="secondary"
            disabled={availableToAdd.length === 0}
            onClick={handleAddExercise}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Exercise
          </Button>
        </div>

        {submittedOnce && validation.generalError && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-3 flex items-center gap-2.5 text-xs text-red-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
            <span>{validation.generalError}</span>
          </div>
        )}

        {/* Ordered Exercise List */}
        <div className="space-y-4">
          {draft.exercises.map((ex, idx) => {
            const machine = getMachineById(ex.machineId);
            const exError = validation.exerciseErrors?.[ex.id];
            const notesError = validation.notesErrors[ex.id];
            return (
              <div
                key={ex.id}
                className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-4 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--sg-border)]">
                  <div>
                    <p className="text-xs font-medium text-[#E63946]">
                      Exercise {idx + 1} of {draft.exercises.length} · {ex.targetMuscleGroup}
                    </p>
                    <h3 className="text-base font-bold text-[var(--sg-text-primary)]">
                      {ex.exerciseName}
                    </h3>
                    <p className="text-xs text-[var(--sg-text-secondary)]">
                      Station: {ex.machineName}
                      {machine
                        ? ` · ${formatWeight(machine.minWeightKg, unit)}–${formatWeight(machine.maxWeightKg, unit)}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <label
                        htmlFor={`card-rest-${ex.id}`}
                        className="text-xs text-[var(--sg-text-secondary)]"
                      >
                        Rest (s):
                      </label>
                      <input
                        id={`card-rest-${ex.id}`}
                        type="number"
                        min={0}
                        max={600}
                        step={15}
                        value={ex.restSeconds}
                        onChange={(e) => handleExerciseRestChange(ex.id, Number(e.target.value))}
                        className="w-20 min-h-[40px] rounded-lg bg-[var(--sg-bg-card)] border border-[var(--sg-border)] px-2 text-center text-xs font-mono tabular-nums text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveExercise(idx, -1)}
                      aria-label={`Move ${ex.exerciseName} up`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-card)] border border-[var(--sg-border)] text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      disabled={idx === draft.exercises.length - 1}
                      onClick={() => handleMoveExercise(idx, 1)}
                      aria-label={`Move ${ex.exerciseName} down`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-card)] border border-[var(--sg-border)] text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      disabled={draft.exercises.length <= 1}
                      onClick={() => handleRemoveExercise(ex.id)}
                      aria-label={`Remove ${ex.exerciseName}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-card)] border border-[var(--sg-border)] text-[var(--sg-text-secondary)] hover:text-red-400 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Exercise-Specific Notes */}
                <div className="space-y-1">
                  <label
                    htmlFor={`card-notes-${ex.id}`}
                    className="block text-xs font-medium text-[var(--sg-text-secondary)]"
                  >
                    Exercise Notes (Optional · max {MAX_EXERCISE_NOTES_LENGTH} chars)
                  </label>
                  <input
                    id={`card-notes-${ex.id}`}
                    type="text"
                    maxLength={MAX_EXERCISE_NOTES_LENGTH}
                    value={ex.notes ?? ''}
                    onChange={(e) => handleExerciseNotesChange(ex.id, e.target.value)}
                    placeholder="e.g., Seat pin 4, 2-second pause at chest, strict control"
                    className="w-full min-h-[40px] rounded-lg bg-[var(--sg-bg-card)] border border-[var(--sg-border)] px-3 text-xs text-[var(--sg-text-primary)] placeholder:text-[var(--sg-text-secondary)]/60 focus:outline-none focus:border-[#E63946]"
                  />
                  {submittedOnce && notesError && (
                    <p role="alert" className="text-xs text-red-400">
                      {notesError}
                    </p>
                  )}
                </div>

                {submittedOnce &&
                  (exError?.exerciseError || exError?.restError || exError?.generalError) && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-300"
                    >
                      {exError.exerciseError || exError.restError || exError.generalError}
                    </div>
                  )}

                {machine && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {ex.pins.map((pin) => (
                      <PinConfigurator
                        key={`${ex.id}-pin-${pin.pinNumber}`}
                        pin={pin}
                        machine={machine}
                        unit={unit}
                        error={submittedOnce ? exError?.pinErrors[pin.pinNumber] : undefined}
                        onChange={(updatedPin) => handleExercisePinChange(ex.id, updatedPin)}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </form>
    </Modal>
  );
}
