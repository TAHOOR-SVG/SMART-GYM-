import { PersonalRecordItem, WeightUnit, WorkoutSessionRecord } from '../types';
import { convertWeight } from './workoutValidation';

export function toLocalDateKey(input: Date | string): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalWeekStart(referenceDate: Date = new Date()): Date {
  const d = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    0,
    0,
    0,
    0
  );
  const day = d.getDay(); // 0 = Sun, 1 = Mon...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return d;
}

export function isSameLocalWeek(
  targetIso: string,
  referenceDate: Date = new Date()
): boolean {
  const target = new Date(targetIso);
  if (Number.isNaN(target.getTime())) return false;

  const weekStart = getLocalWeekStart(referenceDate);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  return target.getTime() >= weekStart.getTime() && target.getTime() < weekEnd.getTime();
}

export function isWithinRecentDays(
  targetIso: string,
  days: number,
  referenceDate: Date = new Date()
): boolean {
  const target = new Date(targetIso);
  if (Number.isNaN(target.getTime())) return false;

  const start = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() - (days - 1),
    0,
    0,
    0,
    0
  );
  const end = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() + 1,
    0,
    0,
    0,
    0
  );

  return target.getTime() >= start.getTime() && target.getTime() < end.getTime();
}

export function recordMatchesExerciseFilter(
  record: WorkoutSessionRecord,
  filterValue: string
): boolean {
  if (filterValue === 'all') return true;
  if (record.machineId === filterValue) return true;
  if (record.exercises?.some((ex) => ex.exerciseId === filterValue || ex.machineId === filterValue)) {
    return true;
  }
  return false;
}

export interface AnalyticsChartPoint {
  dateKey: string;
  date: string;
  sessions: number;
  maxWeight: number;
  totalReps: number;
  volume: number;
}

export function buildAnalyticsSeries(params: {
  records: WorkoutSessionRecord[];
  timeframe: 'weekly' | 'monthly';
  exerciseFilter: string;
  unit: WeightUnit;
  referenceDate?: Date;
}): AnalyticsChartPoint[] {
  const {
    records,
    timeframe,
    exerciseFilter,
    unit,
    referenceDate = new Date(),
  } = params;

  const days = timeframe === 'weekly' ? 7 : 30;
  const filtered = records
    .filter((r) => isWithinRecentDays(r.completedAt, days, referenceDate))
    .filter((r) => recordMatchesExerciseFilter(r, exerciseFilter))
    .sort((a, b) => new Date(a.completedAt).getTime() - new Date(b.completedAt).getTime());

  const byDate = new Map<string, AnalyticsChartPoint>();

  for (const r of filtered) {
    const dateKey = toLocalDateKey(r.completedAt);
    if (!dateKey) continue;

    let maxWeightKg = r.maxWeightKg;
    let totalReps = r.totalReps;
    let totalVolumeKg = r.totalVolumeKg;

    if (exerciseFilter !== 'all' && r.exercises && r.exercises.length > 0) {
      const matchingEx = r.exercises.filter(
        (ex) => ex.exerciseId === exerciseFilter || ex.machineId === exerciseFilter
      );
      if (matchingEx.length > 0) {
        maxWeightKg = matchingEx.reduce((m, ex) => Math.max(m, ex.maxWeightKg), 0);
        totalReps = matchingEx.reduce((s, ex) => s + ex.totalReps, 0);
        totalVolumeKg = matchingEx.reduce((s, ex) => s + ex.totalVolumeKg, 0);
      }
    }

    const displayWeight = convertWeight(maxWeightKg, unit);
    const displayVolume = convertWeight(totalVolumeKg, unit);

    const existing = byDate.get(dateKey);
    if (!existing) {
      byDate.set(dateKey, {
        dateKey,
        date: new Date(r.completedAt).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
        }),
        sessions: 1,
        maxWeight: displayWeight,
        totalReps,
        volume: displayVolume,
      });
    } else {
      existing.sessions += 1;
      existing.maxWeight = Math.max(existing.maxWeight, displayWeight);
      existing.totalReps += totalReps;
      existing.volume = Math.round((existing.volume + displayVolume) * 10) / 10;
    }
  }

  return Array.from(byDate.values());
}

export interface DashboardMetrics {
  totalCompletedWorkouts: number;
  sessionsThisWeek: number;
  totalVolumeKg: number;
  totalReps: number;
  weeklyGoalPercent: number;
}

export function computeDashboardMetrics(params: {
  history: WorkoutSessionRecord[];
  weeklyTargetSessions: number;
  referenceDate?: Date;
}): DashboardMetrics {
  const { history, weeklyTargetSessions, referenceDate = new Date() } = params;
  const sessionsThisWeek = history.filter((r) =>
    isSameLocalWeek(r.completedAt, referenceDate)
  ).length;

  const totalVolumeKg =
    Math.round(history.reduce((sum, r) => sum + (r.totalVolumeKg || 0), 0) * 10) / 10;
  const totalReps = history.reduce((sum, r) => sum + (r.totalReps || 0), 0);
  const safeTarget = Math.max(1, weeklyTargetSessions);
  const weeklyGoalPercent = Math.min(100, Math.round((sessionsThisWeek / safeTarget) * 100));

  return {
    totalCompletedWorkouts: history.length,
    sessionsThisWeek,
    totalVolumeKg,
    totalReps,
    weeklyGoalPercent,
  };
}

export function deriveFallbackPRsFromHistory(
  history: WorkoutSessionRecord[]
): PersonalRecordItem[] {
  const map = new Map<string, PersonalRecordItem>();

  for (const record of history) {
    if (record.exercises && record.exercises.length > 0) {
      for (const ex of record.exercises) {
        const prev = map.get(ex.exerciseId);
        const maxSingleReps = ex.sets.reduce((m, s) => Math.max(m, s.actualReps ?? 0), 0);
        if (!prev) {
          map.set(ex.exerciseId, {
            recordId: ex.exerciseId,
            exerciseId: ex.exerciseId,
            exerciseName: ex.exerciseName,
            machineId: ex.machineId,
            category: ex.category,
            maxWeightKg: ex.maxWeightKg,
            maxReps: maxSingleReps,
            maxVolumeKg: ex.totalVolumeKg,
            maxSets: ex.completedSets,
            achievedAt: record.completedAt,
          });
        } else {
          prev.maxWeightKg = Math.max(prev.maxWeightKg, ex.maxWeightKg);
          prev.maxReps = Math.max(prev.maxReps, maxSingleReps);
          prev.maxVolumeKg = Math.max(prev.maxVolumeKg, ex.totalVolumeKg);
          prev.maxSets = Math.max(prev.maxSets, ex.completedSets);
        }
      }
    }
  }

  return Array.from(map.values());
}
