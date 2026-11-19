import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, BarChart3, Layers, TrendingUp } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { PageHeader } from '../../components/common/PageHeader';
import { EXERCISE_CATALOGUE } from '../../constants/exercises';
import { useAppState } from '../../hooks/useAppState';
import {
  buildAnalyticsSeries,
  deriveFallbackPRsFromHistory,
} from '../../utils/analytics';
import { formatWeight } from '../../utils/workoutValidation';

type TimeframeFilter = 'weekly' | 'monthly';

export default function AnalyticsPage() {
  const navigate = useNavigate();
  const {
    workoutHistory,
    historyLoading,
    historyError,
    personalRecords,
    recordsLoading,
    recordsError,
    settings,
  } = useAppState();

  const [timeframe, setTimeframe] = useState<TimeframeFilter>('weekly');
  const [exerciseFilter, setExerciseFilter] = useState('all');

  const chartSeries = useMemo(
    () =>
      buildAnalyticsSeries({
        records: workoutHistory,
        timeframe,
        exerciseFilter,
        unit: settings.unit,
      }),
    [workoutHistory, timeframe, exerciseFilter, settings.unit]
  );

  const displayedPRs = useMemo(() => {
    const base =
      personalRecords.length > 0
        ? personalRecords
        : deriveFallbackPRsFromHistory(workoutHistory);
    if (exerciseFilter === 'all') return base;
    return base.filter(
      (pr) => pr.exerciseId === exerciseFilter || pr.machineId === exerciseFilter
    );
  }, [personalRecords, workoutHistory, exerciseFilter]);

  const hasData = chartSeries.length > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics & Personal Records"
        subtitle="Track genuine workout frequency, volume progression, per-exercise weight trends, and verified personal records."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-lg bg-[var(--sg-bg-card)] border border-[var(--sg-border)] p-1"
              role="group"
              aria-label="Analytics timeframe"
            >
              {(['weekly', 'monthly'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`min-h-[36px] px-3 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    timeframe === tf
                      ? 'bg-[#E63946] text-white'
                      : 'text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)]'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>

            <label htmlFor="analytics-exercise" className="sr-only">
              Filter by exercise
            </label>
            <select
              id="analytics-exercise"
              value={exerciseFilter}
              onChange={(e) => setExerciseFilter(e.target.value)}
              className="min-h-[42px] rounded-lg bg-[var(--sg-bg-card)] border border-[var(--sg-border)] px-3 text-xs font-medium text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
            >
              <option value="all">All Exercises</option>
              {EXERCISE_CATALOGUE.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {(historyError || recordsError) && (
        <ErrorState
          title="Firestore Analytics Error"
          message={historyError ?? recordsError ?? 'Sync error'}
        />
      )}

      {historyLoading || recordsLoading ? (
        <LoadingState rows={4} label="Loading analytics from Firestore" />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Workout Frequency */}
            <Card padding="lg" className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                    Workout Frequency ({timeframe === 'weekly' ? '7 Days' : '30 Days'})
                  </h2>
                  <p className="text-xs text-[var(--sg-text-secondary)]">
                    Completed training sessions grouped by local calendar day
                  </p>
                </div>
                <BarChart3 className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
              </div>

              <div className="h-64 w-full">
                {hasData ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartSeries}>
                      <CartesianGrid stroke="#292929" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" stroke="#A1A1AA" fontSize={12} />
                      <YAxis stroke="#A1A1AA" fontSize={12} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#181818',
                          borderColor: '#292929',
                          borderRadius: '8px',
                          color: '#FFFFFF',
                        }}
                      />
                      <Bar dataKey="sessions" fill="#E63946" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState
                    className="h-full"
                    icon={BarChart3}
                    title="No frequency data yet"
                    description="Frequency bars populate as completed workout sessions are logged."
                  />
                )}
              </div>
            </Card>

            {/* Total Volume Progression */}
            <Card padding="lg" className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                    Total Volume Progression ({settings.unit})
                  </h2>
                  <p className="text-xs text-[var(--sg-text-secondary)]">
                    Genuine lifted tonnage calculated from completed sets
                  </p>
                </div>
                <Layers className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
              </div>

              <div className="h-64 w-full">
                {hasData ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartSeries}>
                      <CartesianGrid stroke="#292929" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" stroke="#A1A1AA" fontSize={12} />
                      <YAxis stroke="#A1A1AA" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#181818',
                          borderColor: '#292929',
                          borderRadius: '8px',
                          color: '#FFFFFF',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="volume"
                        stroke="#E63946"
                        fill="#E63946"
                        fillOpacity={0.22}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState
                    className="h-full"
                    icon={Layers}
                    title="No volume data yet"
                    description="Total training volume curves appear once sets are completed."
                  />
                )}
              </div>
            </Card>

            {/* Weight Progression */}
            <Card padding="lg" className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                    Peak Weight Progression ({settings.unit})
                  </h2>
                  <p className="text-xs text-[var(--sg-text-secondary)]">
                    {exerciseFilter === 'all'
                      ? 'Peak load across sessions (filter by exercise for direct overload comparison)'
                      : 'Exercise-specific peak weight lifted'}
                  </p>
                </div>
                <TrendingUp className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
              </div>

              <div className="h-64 w-full">
                {hasData ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartSeries}>
                      <CartesianGrid stroke="#292929" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" stroke="#A1A1AA" fontSize={12} />
                      <YAxis stroke="#A1A1AA" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#181818',
                          borderColor: '#292929',
                          borderRadius: '8px',
                          color: '#FFFFFF',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="maxWeight"
                        stroke="#38BDF8"
                        fill="#38BDF8"
                        fillOpacity={0.18}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState
                    className="h-full"
                    icon={TrendingUp}
                    title="No weight progression data"
                    description="Load progression appears after completing sessions."
                  />
                )}
              </div>
            </Card>

            {/* Repetition Progression */}
            <Card padding="lg" className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                    Repetition Output
                  </h2>
                  <p className="text-xs text-[var(--sg-text-secondary)]">
                    Completed repetitions recorded per training day
                  </p>
                </div>
                <TrendingUp className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              </div>

              <div className="h-64 w-full">
                {hasData ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartSeries}>
                      <CartesianGrid stroke="#292929" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" stroke="#A1A1AA" fontSize={12} />
                      <YAxis stroke="#A1A1AA" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#181818',
                          borderColor: '#292929',
                          borderRadius: '8px',
                          color: '#FFFFFF',
                        }}
                      />
                      <Line type="monotone" dataKey="totalReps" stroke="#22C55E" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState
                    className="h-full"
                    icon={TrendingUp}
                    title="No repetition trends yet"
                    description="Repetition totals update when completed sets are saved."
                  />
                )}
              </div>
            </Card>
          </div>

          {/* Per-Exercise Personal Records */}
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--sg-border)]">
              <div>
                <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                  Personal Records by Exercise
                </h2>
                <p className="text-xs text-[var(--sg-text-secondary)]">
                  Strictly tracked per individual exercise across completed sessions (never mixed across stations)
                </p>
              </div>
              <Award className="h-5 w-5 text-[#E63946]" aria-hidden="true" />
            </div>

            {displayedPRs.length === 0 ? (
              <EmptyState
                icon={Award}
                title="No personal records established yet"
                description="PR milestones update transactionally only after valid completed workout sessions—never from cancelled or synthetic entries."
                action={
                  <Button variant="primary" size="sm" onClick={() => navigate('/live-workout')}>
                    Start First Session
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {displayedPRs.map((pr) => (
                  <div
                    key={pr.recordId}
                    className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-4 space-y-2.5"
                  >
                    <div>
                      <p className="text-xs font-medium text-[#E63946]">{pr.category}</p>
                      <h3 className="text-sm font-bold text-[var(--sg-text-primary)]">
                        {pr.exerciseName}
                      </h3>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-[var(--sg-border)]">
                      <div>
                        <span className="text-[var(--sg-text-secondary)]">Max Weight</span>
                        <p className="font-mono font-bold tabular-nums text-[var(--sg-text-primary)]">
                          {formatWeight(pr.maxWeightKg, settings.unit)}
                        </p>
                      </div>
                      <div>
                        <span className="text-[var(--sg-text-secondary)]">Best Set Reps</span>
                        <p className="font-mono font-bold tabular-nums text-[var(--sg-text-primary)]">
                          {pr.maxReps} reps
                        </p>
                      </div>
                      <div>
                        <span className="text-[var(--sg-text-secondary)]">Max Volume</span>
                        <p className="font-mono font-bold tabular-nums text-[var(--sg-text-primary)]">
                          {formatWeight(pr.maxVolumeKg, settings.unit)}
                        </p>
                      </div>
                      <div>
                        <span className="text-[var(--sg-text-secondary)]">Max Sets</span>
                        <p className="font-mono font-bold tabular-nums text-[var(--sg-text-primary)]">
                          {pr.maxSets} sets
                        </p>
                      </div>
                    </div>
                    <p className="text-[11px] text-[var(--sg-text-secondary)]">
                      Achieved {new Date(pr.achievedAt).toLocaleDateString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
