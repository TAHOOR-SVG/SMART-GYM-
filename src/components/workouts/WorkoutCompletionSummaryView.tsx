import React from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  Cpu,
  History,
  Layers,
  TrendingDown,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { SessionCompletionSummary, WeightUnit } from '../../types';
import { formatDuration, formatWeight } from '../../utils/workoutValidation';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { PageHeader } from '../common/PageHeader';

interface WorkoutCompletionSummaryViewProps {
  summary: SessionCompletionSummary;
  unit: WeightUnit;
  onNavigateAndClear: (path: string) => void;
}

export function WorkoutCompletionSummaryView({
  summary,
  unit,
  onNavigateAndClear,
}: WorkoutCompletionSummaryViewProps) {
  const isHardware = summary.executionMode === 'hardware';
  const cmp = summary.previousComparison;

  const formatSignedWeightDelta = (deltaKg: number) => {
    const sign = deltaKg > 0 ? '+' : deltaKg < 0 ? '-' : '';
    return `${sign}${formatWeight(Math.abs(deltaKg), unit)}`;
  };

  const formatSignedCountDelta = (delta: number, suffix: string) => {
    if (delta === 0) return `0 ${suffix}`;
    return `${delta > 0 ? '+' : ''}${delta} ${suffix}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workout Completion Summary"
        subtitle={`${summary.workoutName}${
          summary.sourceCardName
            ? ` · From Card v${summary.sourceCardVersion ?? 1}`
            : ''
        } · ${isHardware ? 'Hardware-Verified Mode' : 'Manual Tracking Mode'}`}
        actions={
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
              isHardware
                ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-950/30 border-amber-500/40 text-amber-300'
            }`}
          >
            {isHardware ? (
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isHardware ? 'Hardware Verified' : 'Manual Tracking'}
          </span>
        }
      />

      {/* Core Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <p className="text-xs font-medium text-[var(--sg-text-secondary)]">Duration</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
            {formatDuration(summary.durationSeconds)}
          </p>
          <p className="mt-1 text-xs text-[var(--sg-text-secondary)]">
            Active training timer
          </p>
        </Card>

        <Card>
          <p className="text-xs font-medium text-[var(--sg-text-secondary)]">
            Actual Lifted Volume
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#E63946]">
            {formatWeight(summary.totalVolumeKg, unit)}
          </p>
          <p className="mt-1 text-xs text-[var(--sg-text-secondary)] font-mono tabular-nums">
            {summary.totalReps} actual reps · Peak {formatWeight(summary.maxWeightKg, unit)}
          </p>
        </Card>

        <Card>
          <p className="text-xs font-medium text-[var(--sg-text-secondary)]">
            Sets Outcome
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-400">
            {summary.completedSetsCount} / {summary.totalPlannedSets}
          </p>
          <p className="mt-1 text-xs text-[var(--sg-text-secondary)] font-mono tabular-nums">
            {summary.skippedSetsCount} skipped · {summary.incompleteSetsCount} unlogged
          </p>
        </Card>

        <Card>
          <p className="text-xs font-medium text-[var(--sg-text-secondary)]">
            Personal Records
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
            {summary.newPersonalRecordsCount}
          </p>
          <p className="mt-1 text-xs text-[var(--sg-text-secondary)]">
            {summary.newPersonalRecordsCount > 0
              ? 'New exercise benchmarks saved'
              : 'Synced against existing PRs'}
          </p>
        </Card>
      </div>

      {/* Previous Card Session Comparison */}
      {summary.sourceCardId && (
        <Card padding="lg" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                Card Progression Comparison
              </h2>
              <p className="text-xs text-[var(--sg-text-secondary)]">
                {summary.sourceCardName ?? summary.workoutName} · Snapshot v
                {summary.sourceCardVersion ?? 1}
              </p>
            </div>
            {cmp && (
              <span className="text-xs font-mono text-[var(--sg-text-secondary)]">
                vs {new Date(cmp.previousCompletedAt).toLocaleDateString()}
              </span>
            )}
          </div>

          {!cmp ? (
            <p className="text-xs text-[var(--sg-text-secondary)] leading-relaxed">
              First completed session recorded for this Workout Card. Your actual volume, reps, and top weights now serve as the baseline for future comparisons.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3">
                <p className="text-[var(--sg-text-secondary)]">Volume Delta</p>
                <p
                  className={`mt-1 text-sm font-bold font-mono tabular-nums inline-flex items-center gap-1 ${
                    cmp.volumeDeltaKg > 0
                      ? 'text-emerald-400'
                      : cmp.volumeDeltaKg < 0
                        ? 'text-amber-300'
                        : 'text-[var(--sg-text-primary)]'
                  }`}
                >
                  {cmp.volumeDeltaKg >= 0 ? (
                    <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {formatSignedWeightDelta(cmp.volumeDeltaKg)}
                </p>
              </div>

              <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3">
                <p className="text-[var(--sg-text-secondary)]">Actual Reps Delta</p>
                <p
                  className={`mt-1 text-sm font-bold font-mono tabular-nums ${
                    cmp.repsDelta > 0
                      ? 'text-emerald-400'
                      : cmp.repsDelta < 0
                        ? 'text-amber-300'
                        : 'text-[var(--sg-text-primary)]'
                  }`}
                >
                  {formatSignedCountDelta(cmp.repsDelta, 'reps')}
                </p>
              </div>

              <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3">
                <p className="text-[var(--sg-text-secondary)]">Peak Load Delta</p>
                <p
                  className={`mt-1 text-sm font-bold font-mono tabular-nums ${
                    cmp.maxWeightDeltaKg > 0
                      ? 'text-emerald-400'
                      : cmp.maxWeightDeltaKg < 0
                        ? 'text-amber-300'
                        : 'text-[var(--sg-text-primary)]'
                  }`}
                >
                  {formatSignedWeightDelta(cmp.maxWeightDeltaKg)}
                </p>
              </div>

              <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3">
                <p className="text-[var(--sg-text-secondary)]">Completed Sets</p>
                <p className="mt-1 text-sm font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
                  {formatSignedCountDelta(cmp.completedSetsDelta, 'sets')}
                </p>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Completed Exercises Breakdown */}
      <Card padding="lg" className="space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--sg-border)]">
          <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
            Completed Exercise Breakdown
          </h2>
          {summary.newPersonalRecordsCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E63946]">
              <Award className="h-4 w-4" aria-hidden="true" />
              {summary.newPersonalRecordsCount} PR Updated
            </span>
          )}
        </div>

        <div className="space-y-3">
          {summary.completedExercises.map((ex, idx) => (
            <div
              key={`${ex.exerciseId}-${idx}`}
              className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-4 space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[var(--sg-text-primary)]">
                    {ex.exerciseName}
                  </h3>
                  <p className="text-xs text-[var(--sg-text-secondary)]">
                    {ex.machineName} · {ex.completedSets} completed
                    {(ex.skippedSets ?? 0) > 0 ? ` · ${ex.skippedSets} skipped` : ''}
                    {(ex.incompleteSets ?? 0) > 0 ? ` · ${ex.incompleteSets} unlogged` : ''}
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-[var(--sg-text-primary)] font-semibold">
                  {ex.totalReps} reps · {formatWeight(ex.totalVolumeKg, unit)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ex.sets.map((s) => (
                  <div
                    key={`${ex.exerciseId}-summary-set-${s.setNumber}`}
                    className="rounded-lg bg-[var(--sg-bg-card)] border border-[var(--sg-border)] px-3 py-2 text-xs font-mono tabular-nums"
                  >
                    <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Set {s.setNumber} (Pin {s.pinNumber})
                    </p>
                    <p className="mt-0.5 font-semibold text-[var(--sg-text-primary)]">
                      {formatWeight(s.actualWeightKg ?? 0, unit)} × {s.actualReps ?? 0}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Post-Completion Navigation */}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => onNavigateAndClear('/cards')}>
          <Layers className="h-4 w-4" aria-hidden="true" />
          Back to My Workout Cards
        </Button>
        <Button variant="secondary" onClick={() => onNavigateAndClear('/history')}>
          <History className="h-4 w-4" aria-hidden="true" />
          View Workout History
        </Button>
        <Button variant="outline" onClick={() => onNavigateAndClear('/analytics')}>
          <BarChart3 className="h-4 w-4" aria-hidden="true" />
          View Analytics
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
