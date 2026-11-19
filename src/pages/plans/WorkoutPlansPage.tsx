import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  CheckCircle2,
  Play,
  Plus,
  RotateCcw,
  Star,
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
import { useAppState } from '../../hooks/useAppState';
import { PlanSplitType, PlannedWorkoutItem, WorkoutPlan } from '../../types';

const SPLIT_TYPES: ReadonlyArray<PlanSplitType> = [
  'Push Day',
  'Pull Day',
  'Leg Day',
  'Full Body',
  'Custom Workout',
];

const DAYS_OF_WEEK = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export default function WorkoutPlansPage() {
  const navigate = useNavigate();
  const {
    savedConfigs,
    workoutPlans,
    plansLoading,
    plansMutating,
    plansError,
    createWorkoutPlan,
    updateWorkoutPlanById,
    activateWorkoutPlanById,
    deleteWorkoutPlanById,
    activeSession,
    startWorkoutSession,
    sessionMutating,
    pushToast,
  } = useAppState();

  const readyWorkouts = useMemo(
    () => savedConfigs.filter((w) => !w.isDraft),
    [savedConfigs]
  );

  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planName, setPlanName] = useState('');
  const [splitType, setSplitType] = useState<PlanSplitType>('Full Body');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [days, setDays] = useState<PlannedWorkoutItem[]>([]);

  const [selectedDayOfWeek, setSelectedDayOfWeek] = useState<string>('Monday');
  const [selectedDayLabel, setSelectedDayLabel] = useState<string>('Session 1');
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string>('');
  const [deleteTarget, setDeleteTarget] = useState<WorkoutPlan | null>(null);

  const effectiveWorkoutId = selectedWorkoutId || readyWorkouts[0]?.id || '';

  const resetForm = () => {
    setEditingPlanId(null);
    setPlanName('');
    setSplitType('Full Body');
    setDescription('');
    setIsActive(workoutPlans.length === 0);
    setDays([]);
    setSelectedDayOfWeek('Monday');
    setSelectedDayLabel('Session 1');
    setSelectedWorkoutId(readyWorkouts[0]?.id ?? '');
  };

  const loadPlanIntoForm = (plan: WorkoutPlan) => {
    setEditingPlanId(plan.id);
    setPlanName(plan.planName);
    setSplitType(plan.splitType);
    setDescription(plan.description);
    setIsActive(plan.isActive);
    setDays(plan.days);
  };

  const handleAddDaySlot = () => {
    const workout = readyWorkouts.find((w) => w.id === effectiveWorkoutId);
    if (!workout) {
      pushToast({
        title: 'No ready workout selected',
        description: 'Save a validated (non-draft) workout first before adding it to a plan.',
        variant: 'warning',
      });
      return;
    }
    if (days.length >= 14) {
      pushToast({
        title: 'Plan limit reached',
        description: 'A workout plan can schedule up to 14 sessions.',
        variant: 'warning',
      });
      return;
    }

    const newItem: PlannedWorkoutItem = {
      dayId: `day-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dayOfWeek: selectedDayOfWeek,
      dayLabel: selectedDayLabel.trim() || selectedDayOfWeek,
      workoutId: workout.id,
      workoutName: workout.workoutName,
      completedSessionId: null,
      lastCompletedAt: null,
    };

    setDays((prev) => [...prev, newItem]);
    setSelectedDayLabel(`Session ${days.length + 2}`);
  };

  const handleRemoveDaySlot = (dayId: string) => {
    setDays((prev) => prev.filter((d) => d.dayId !== dayId));
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (plansMutating) return;
    if (planName.trim().length < 2) {
      pushToast({
        title: 'Plan name too short',
        description: 'Enter at least 2 characters for the plan name.',
        variant: 'error',
      });
      return;
    }

    try {
      if (editingPlanId) {
        const existing = workoutPlans.find((p) => p.id === editingPlanId);
        if (!existing) return;
        await updateWorkoutPlanById({
          ...existing,
          planName: planName.trim(),
          splitType,
          description: description.trim(),
          isActive,
          days,
        });
        pushToast({
          title: 'Workout plan updated',
          description: `"${planName.trim()}" saved to Firestore.`,
          variant: 'success',
        });
      } else {
        await createWorkoutPlan({
          planName: planName.trim(),
          splitType,
          description: description.trim(),
          isActive,
          days,
        });
        pushToast({
          title: 'Workout plan created',
          description: `"${planName.trim()}" saved to your SmartGym account.`,
          variant: 'success',
        });
      }
      resetForm();
    } catch (err) {
      pushToast({
        title: 'Unable to save plan',
        description: err instanceof Error ? err.message : 'Plan save error.',
        variant: 'error',
      });
    }
  };

  const handleLaunchPlannedWorkout = async (plan: WorkoutPlan, day: PlannedWorkoutItem) => {
    if (sessionMutating) return;
    if (activeSession) {
      pushToast({
        title: 'Session already active',
        description: `Resume or cancel "${activeSession.workoutName}" before starting another session.`,
        variant: 'warning',
      });
      navigate('/live-workout');
      return;
    }

    const workout = readyWorkouts.find((w) => w.id === day.workoutId);
    if (!workout) {
      pushToast({
        title: 'Workout missing or draft',
        description:
          'This planned workout was removed or marked as draft. Re-assign a saved workout in Edit Plan.',
        variant: 'error',
      });
      return;
    }

    try {
      await startWorkoutSession({
        workout,
        planId: plan.id,
        planDayId: day.dayId,
      });
      navigate('/live-workout');
    } catch (err) {
      pushToast({
        title: 'Failed to launch planned session',
        description: err instanceof Error ? err.message : 'Unable to start session.',
        variant: 'error',
      });
    }
  };

  const handleResetPlanCompletions = async (plan: WorkoutPlan) => {
    if (plansMutating) return;
    try {
      await updateWorkoutPlanById({
        ...plan,
        days: plan.days.map((d) => ({
          ...d,
          completedSessionId: null,
          lastCompletedAt: null,
        })),
      });
      pushToast({
        title: 'Plan cycle reset',
        description: `Ready for a new training week on "${plan.planName}".`,
        variant: 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Reset failed',
        description: err instanceof Error ? err.message : 'Unable to reset plan cycle.',
        variant: 'error',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || plansMutating) return;
    try {
      await deleteWorkoutPlanById(deleteTarget.id);
      if (editingPlanId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      pushToast({
        title: 'Plan deleted',
        description: `"${deleteTarget.planName}" removed from Firestore.`,
        variant: 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete plan.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personal Workout Plans"
        subtitle="Organize your saved workouts into structured training splits, activate a weekly schedule, and track session completions."
        actions={
          <Button variant="secondary" size="sm" onClick={() => navigate('/workouts')}>
            Build More Workouts
          </Button>
        }
      />

      {plansError && <ErrorState title="Firestore Plan Sync Error" message={plansError} />}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Create / Edit Plan Form */}
        <Card padding="lg" className="xl:col-span-5 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--sg-border)]">
            <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
              {editingPlanId ? 'Edit Workout Plan' : 'Create Personal Plan'}
            </h2>
            {editingPlanId && (
              <Button variant="ghost" size="sm" onClick={resetForm}>
                Cancel Edit
              </Button>
            )}
          </div>

          <form onSubmit={handleSavePlan} className="space-y-4">
            <Input
              label="Plan Name"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              placeholder="e.g., 3-Day Strength Split"
              required
            />

            <div className="space-y-1.5">
              <label
                htmlFor="plan-split-select"
                className="block text-sm font-medium text-[var(--sg-text-primary)]"
              >
                Split Category
              </label>
              <select
                id="plan-split-select"
                value={splitType}
                onChange={(e) => setSplitType(e.target.value as PlanSplitType)}
                className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3.5 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
              >
                {SPLIT_TYPES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="plan-description"
                className="block text-sm font-medium text-[var(--sg-text-primary)]"
              >
                Notes / Focus (optional)
              </label>
              <textarea
                id="plan-description"
                rows={2}
                maxLength={300}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Progressive overload across compounds and four-pin cable dropsets."
                className="w-full rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3 text-sm text-[var(--sg-text-primary)] placeholder:text-[var(--sg-text-secondary)]/60 focus:outline-none focus:border-[#E63946]"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-sm text-[var(--sg-text-primary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-[#E63946] cursor-pointer"
              />
              <span>Set as Active Training Plan</span>
            </label>

            {/* Assign Training Days */}
            <div className="pt-4 border-t border-[var(--sg-border)] space-y-3">
              <h3 className="text-xs font-semibold text-[var(--sg-text-secondary)] uppercase tracking-wider">
                Assign Workouts to Training Days
              </h3>

              {readyWorkouts.length === 0 ? (
                <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3 text-xs text-[var(--sg-text-secondary)]">
                  No completed saved workouts available yet. Create and save a workout in the
                  Workout Builder first.
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="plan-day-select" className="block text-xs text-[var(--sg-text-secondary)] mb-1">
                        Day of Week
                      </label>
                      <select
                        id="plan-day-select"
                        value={selectedDayOfWeek}
                        onChange={(e) => setSelectedDayOfWeek(e.target.value)}
                        className="w-full min-h-[40px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-xs text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
                      >
                        {DAYS_OF_WEEK.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="plan-day-label" className="block text-xs text-[var(--sg-text-secondary)] mb-1">
                        Day Label
                      </label>
                      <input
                        id="plan-day-label"
                        type="text"
                        maxLength={40}
                        value={selectedDayLabel}
                        onChange={(e) => setSelectedDayLabel(e.target.value)}
                        placeholder="e.g., Push A"
                        className="w-full min-h-[40px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-xs text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
                      />
                    </div>
                  </div>

                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <label htmlFor="plan-workout-select" className="block text-xs text-[var(--sg-text-secondary)] mb-1">
                        Saved Workout
                      </label>
                      <select
                        id="plan-workout-select"
                        value={effectiveWorkoutId}
                        onChange={(e) => setSelectedWorkoutId(e.target.value)}
                        className="w-full min-h-[40px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-xs text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
                      >
                        {readyWorkouts.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.workoutName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Button type="button" variant="secondary" size="sm" onClick={handleAddDaySlot}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add Day
                    </Button>
                  </div>
                </div>
              )}

              {days.length > 0 && (
                <div className="space-y-2 max-h-56 overflow-y-auto pt-1">
                  {days.map((d) => (
                    <div
                      key={d.dayId}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--sg-text-primary)] truncate">
                          {d.dayOfWeek} · {d.dayLabel}
                        </p>
                        <p className="text-[var(--sg-text-secondary)] truncate">{d.workoutName}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveDaySlot(d.dayId)}
                        aria-label={`Remove ${d.dayLabel}`}
                        className="p-1.5 text-[var(--sg-text-secondary)] hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Button type="submit" variant="primary" fullWidth loading={plansMutating}>
              {editingPlanId ? 'Update Workout Plan' : 'Save Personal Plan'}
            </Button>
          </form>
        </Card>

        {/* Right: Existing Plans */}
        <div className="xl:col-span-7 space-y-4">
          {plansLoading ? (
            <LoadingState rows={4} label="Loading workout plans from Firestore" />
          ) : workoutPlans.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No workout plans created yet"
              description="Plans are never auto-generated. Create a structured Push, Pull, Leg, or Custom plan using your saved workouts."
            />
          ) : (
            workoutPlans.map((plan) => {
              const completedDays = plan.days.filter((d) => Boolean(d.completedSessionId)).length;
              return (
                <Card
                  key={plan.id}
                  padding="lg"
                  className={`space-y-4 ${
                    plan.isActive ? 'border-[#E63946]/70' : ''
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-[var(--sg-border)]">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-bold text-[var(--sg-text-primary)]">
                          {plan.planName}
                        </h3>
                        {plan.isActive && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#E63946]">
                            <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                            Active Plan
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5">
                        {plan.splitType} · {completedDays} / {plan.days.length} scheduled sessions
                        completed
                      </p>
                      {plan.description && (
                        <p className="text-xs text-[var(--sg-text-secondary)] mt-2">
                          {plan.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!plan.isActive && (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={plansMutating}
                          onClick={() => activateWorkoutPlanById(plan.id)}
                        >
                          Activate
                        </Button>
                      )}
                      {completedDays > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={plansMutating}
                          onClick={() => handleResetPlanCompletions(plan)}
                          title="Reset week completion flags"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Reset Cycle
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => loadPlanIntoForm(plan)}
                      >
                        Edit
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(plan)}
                        aria-label={`Delete plan ${plan.planName}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[var(--sg-border)] text-[var(--sg-text-secondary)] hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {plan.days.length === 0 ? (
                    <p className="text-xs text-[var(--sg-text-secondary)]">
                      No workouts assigned to training days yet. Click Edit to schedule sessions.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {plan.days.map((day) => {
                        const isDone = Boolean(day.completedSessionId);
                        return (
                          <div
                            key={day.dayId}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3.5"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                {isDone ? (
                                  <CheckCircle2
                                    className="h-4 w-4 text-emerald-400 shrink-0"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <CalendarDays
                                    className="h-4 w-4 text-[var(--sg-text-secondary)] shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                                <p className="text-sm font-semibold text-[var(--sg-text-primary)] truncate">
                                  {day.dayOfWeek} · {day.dayLabel}
                                </p>
                              </div>
                              <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5 pl-6">
                                Routine: {day.workoutName}
                                {isDone && day.lastCompletedAt
                                  ? ` · Completed ${new Date(day.lastCompletedAt).toLocaleDateString()}`
                                  : ''}
                              </p>
                            </div>

                            <Button
                              variant={isDone ? 'secondary' : 'primary'}
                              size="sm"
                              loading={sessionMutating}
                              onClick={() => handleLaunchPlannedWorkout(plan, day)}
                            >
                              <Play className="h-3.5 w-3.5" aria-hidden="true" />
                              {isDone ? 'Run Again' : 'Start Session'}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              );
            })
          )}
        </div>
      </div>

      {/* Delete Plan Confirmation */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Workout Plan?"
        description="Removes this plan from your Firestore account without deleting saved workouts."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={plansMutating} onClick={handleConfirmDelete}>
              Delete Plan
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--sg-text-secondary)]">
          Are you sure you want to delete{' '}
          <span className="font-semibold text-[var(--sg-text-primary)]">
            {deleteTarget?.planName}
          </span>
          ?
        </p>
      </Modal>
    </div>
  );
}
