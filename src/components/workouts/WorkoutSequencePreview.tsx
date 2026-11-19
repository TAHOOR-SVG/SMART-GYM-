import React from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react';
import {
  Machine,
  WeightUnit,
  WorkoutConfig,
  WorkoutSummary,
  WorkoutValidationResult,
} from '../../types';
import {
  formatDuration,
  formatWeight,
  normalizeWorkoutExercises,
} from '../../utils/workoutValidation';
import { Card } from '../common/Card';

interface WorkoutSequencePreviewProps {
  config: WorkoutConfig;
  machine: Machine | undefined;
  summary: WorkoutSummary;
  validation: WorkoutValidationResult;
  unit: WeightUnit;
}

export function WorkoutSequencePreview({
  config,
  summary,
  validation,
  unit,
}: WorkoutSequencePreviewProps) {
  const exercises = normalizeWorkoutExercises(config);

  return (
    <Card padding="lg" className="space-y-5">
      <div className="flex items-start justify-between gap-3 pb-4 border-b border-[var(--sg-border)]">
        <div>
          <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
            Workout Sequence Review
          </h2>
          <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5">
            {exercises.length} {exercises.length === 1 ? 'exercise' : 'exercises'} ·{' '}
            {config.isDraft ? 'Draft Mode' : 'Ready for Execution'}
          </p>
        </div>
        {config.isDraft ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            Draft
          </span>
        ) : validation.valid ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Valid
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            Needs Fix
          </span>
        )}
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-3 gap-2.5 text-center">
        <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-2.5">
          <p className="text-[11px] text-[var(--sg-text-secondary)]">Total Sets</p>
          <p className="mt-1 text-base font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
            {summary.enabledPinCount}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-2.5">
          <p className="text-[11px] text-[var(--sg-text-secondary)]">Total Reps</p>
          <p className="mt-1 text-base font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
            {summary.totalReps}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-2.5">
          <p className="text-[11px] text-[var(--sg-text-secondary)]">Volume</p>
          <p className="mt-1 text-base font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
            {formatWeight(summary.totalVolumeKg, unit)}
          </p>
        </div>
      </div>

      {/* Exercise Breakdown */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs">
          <h3 className="font-semibold text-[var(--sg-text-secondary)] uppercase tracking-wider">
            Execution Order
          </h3>
          {typeof summary.estimatedRestSeconds === 'number' && summary.estimatedRestSeconds > 0 && (
            <span className="text-[var(--sg-text-secondary)] font-mono tabular-nums">
              Est. rest {formatDuration(summary.estimatedRestSeconds)}
            </span>
          )}
        </div>

        {exercises.length === 0 ? (
          <p className="text-xs text-red-400">Add at least one exercise to build this workout.</p>
        ) : (
          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {exercises.map((ex, exIdx) => {
              const enabledPins = [...ex.pins]
                .filter((p) => p.enabled)
                .sort((a, b) => a.pinNumber - b.pinNumber);
              return (
                <div
                  key={ex.id}
                  className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--sg-text-primary)] truncate">
                      {exIdx + 1}. {ex.exerciseName}
                    </span>
                    <span className="text-[var(--sg-text-secondary)] font-mono shrink-0">
                      {ex.restSeconds}s rest
                    </span>
                  </div>
                  {enabledPins.length === 0 ? (
                    <p className="text-xs text-amber-400">No pins enabled</p>
                  ) : (
                    <ol className="space-y-1">
                      {enabledPins.map((pin, setIdx) => (
                        <li
                          key={pin.pinNumber}
                          className="flex items-center justify-between text-xs text-[var(--sg-text-secondary)]"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <span className="font-mono">S{setIdx + 1}</span>
                            <ArrowRight className="h-3 w-3 text-[#E63946]" aria-hidden="true" />
                            <span>Pin {pin.pinNumber}</span>
                          </span>
                          <span className="font-mono tabular-nums text-[var(--sg-text-primary)]">
                            {formatWeight(pin.weightKg, unit)} ×{' '}
                            {Number.isFinite(pin.targetReps) ? pin.targetReps : 0}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {config.workoutName.trim().length > 0 && (
        <p className="text-xs text-[var(--sg-text-secondary)] pt-2 border-t border-[var(--sg-border)]">
          Workout title:{' '}
          <span className="text-[var(--sg-text-primary)] font-medium">{config.workoutName}</span>
        </p>
      )}
    </Card>
  );
}
