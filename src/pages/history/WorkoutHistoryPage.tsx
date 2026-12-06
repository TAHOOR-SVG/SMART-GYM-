import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QueryDocumentSnapshot } from 'firebase/firestore';
import { Calendar, Cpu, History, SlidersHorizontal, UserCheck } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusIndicator } from '../../components/common/StatusIndicator';
import { EXERCISE_CATALOGUE } from '../../constants/exercises';
import { useAppState } from '../../hooks/useAppState';
import { useAuth } from '../../hooks/useAuth';
import { extractFriendlyFirestoreMessage } from '../../services/firebase/firebase';
import { fetchWorkoutHistoryPage } from '../../services/firebase/historyService';
import { WorkoutSessionRecord } from '../../types';
import {
  isWithinRecentDays,
  recordMatchesExerciseFilter,
  toLocalDateKey,
} from '../../utils/analytics';
import { formatDuration, formatWeight } from '../../utils/workoutValidation';

type DateRangeFilter = 'all' | '7d' | '30d' | 'custom';
const PAGE_SIZE = 10;

export default function WorkoutHistoryPage() {
  const navigate = useNavigate();
  const { user, profileReady } = useAuth();
  const { workoutHistory: realtimeLatest, workoutCards, settings } = useAppState();

  const [pagedItems, setPagedItems] = useState<WorkoutSessionRecord[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('all');
  const [customDate, setCustomDate] = useState('');
  const [exerciseFilter, setExerciseFilter] = useState('all');
  const [cardFilter, setCardFilter] = useState('all');
  const [selectedSession, setSelectedSession] = useState<WorkoutSessionRecord | null>(null);

  const loadFirstPage = useCallback(async () => {
    if (!user || !profileReady) return;
    setLoadingInitial(true);
    setPageError(null);
    try {
      const res = await fetchWorkoutHistoryPage({ uid: user.uid, pageSize: PAGE_SIZE });
      setPagedItems(res.items);
      setCursor(res.lastCursor);
      setHasMore(res.hasMore);
    } catch (err) {
      setPageError(extractFriendlyFirestoreMessage(err));
    } finally {
      setLoadingInitial(false);
    }
  }, [user, profileReady]);

  useEffect(() => {
    void loadFirstPage();
  }, [loadFirstPage, realtimeLatest.length]);

  const handleLoadMore = async () => {
    if (!user || !cursor || loadingMore) return;
    setLoadingMore(true);
    setPageError(null);
    try {
      const res = await fetchWorkoutHistoryPage({
        uid: user.uid,
        pageSize: PAGE_SIZE,
        cursor,
      });
      setPagedItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const additions = res.items.filter((item) => !seen.has(item.id));
        return [...prev, ...additions];
      });
      setCursor(res.lastCursor);
      setHasMore(res.hasMore);
    } catch (err) {
      setPageError(extractFriendlyFirestoreMessage(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const cardFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    workoutCards.forEach((c) => map.set(c.id, c.name));
    const source = pagedItems.length > 0 ? pagedItems : realtimeLatest;
    source.forEach((r) => {
      if (r.sourceCardId && !map.has(r.sourceCardId)) {
        map.set(r.sourceCardId, r.sourceCardName ?? r.workoutName);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [workoutCards, pagedItems, realtimeLatest]);

  const filteredRecords = useMemo(() => {
    const source = pagedItems.length > 0 ? pagedItems : realtimeLatest;
    return source.filter((record) => {
      if (cardFilter === '__cards_only__' && !record.sourceCardId) {
        return false;
      }
      if (cardFilter !== 'all' && cardFilter !== '__cards_only__' && record.sourceCardId !== cardFilter) {
        return false;
      }
      if (!recordMatchesExerciseFilter(record, exerciseFilter)) {
        return false;
      }
      if (dateFilter === '7d') {
        return isWithinRecentDays(record.completedAt, 7);
      }
      if (dateFilter === '30d') {
        return isWithinRecentDays(record.completedAt, 30);
      }
      if (dateFilter === 'custom' && customDate) {
        return toLocalDateKey(record.completedAt) === customDate;
      }
      return true;
    });
  }, [pagedItems, realtimeLatest, dateFilter, customDate, exerciseFilter, cardFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workout History"
        subtitle="Review completed strength sessions, manual vs hardware verification mode, and full set breakdowns synced via Firestore."
        actions={<StatusIndicator variant="success" label="Firestore Real-Time Sync" />}
      />

      {/* Filters Bar */}
      <Card padding="md">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--sg-text-secondary)]">
              Date Range
            </span>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Date filters">
              {(
                [
                  { id: 'all', label: 'All Time' },
                  { id: '7d', label: 'Last 7 Days' },
                  { id: '30d', label: 'Last 30 Days' },
                  { id: 'custom', label: 'Specific Date' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDateFilter(item.id)}
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    dateFilter === item.id
                      ? 'bg-[#E63946] text-white'
                      : 'bg-[var(--sg-bg-secondary)] text-[var(--sg-text-secondary)] border border-[var(--sg-border)] hover:text-[var(--sg-text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-auto">
            {dateFilter === 'custom' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="history-custom-date"
                  className="block text-xs font-medium text-[var(--sg-text-secondary)]"
                >
                  Select Date
                </label>
                <div className="relative">
                  <Calendar
                    className="h-4 w-4 text-[var(--sg-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="history-custom-date"
                    type="date"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] pl-9 pr-3 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5 sm:min-w-[200px]">
              <label
                htmlFor="history-card-filter"
                className="block text-xs font-medium text-[var(--sg-text-secondary)]"
              >
                Workout Card Filter
              </label>
              <select
                id="history-card-filter"
                value={cardFilter}
                onChange={(e) => setCardFilter(e.target.value)}
                className="w-full min-h-[42px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
              >
                <option value="all">All Sessions</option>
                <option value="__cards_only__">All Card Sessions</option>
                {cardFilterOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 sm:min-w-[220px]">
              <label
                htmlFor="history-exercise-filter"
                className="block text-xs font-medium text-[var(--sg-text-secondary)]"
              >
                Exercise Filter
              </label>
              <select
                id="history-exercise-filter"
                value={exerciseFilter}
                onChange={(e) => setExerciseFilter(e.target.value)}
                className="w-full min-h-[42px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
              >
                <option value="all">All Exercises</option>
                {EXERCISE_CATALOGUE.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.category})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </Card>

      {/* Content States */}
      {loadingInitial ? (
        <LoadingState rows={4} label="Loading workout history from Firestore" />
      ) : pageError ? (
        <ErrorState title="Firestore Sync Error" message={pageError} />
      ) : filteredRecords.length === 0 ? (
        <EmptyState
          icon={History}
          title="No completed workouts recorded"
          description="SmartGym only displays genuine completed workout sessions. Complete a manual tracking session in Live Workout to record history."
          action={
            <Button variant="primary" size="sm" onClick={() => navigate('/live-workout')}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Start a Workout Session
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredRecords.map((record) => {
            const isHardware = record.executionMode === 'hardware';
            return (
              <Card
                key={record.id}
                padding="md"
                className="flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                      {record.workoutName}
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                        isHardware ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {isHardware ? (
                        <Cpu className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <UserCheck className="h-3 w-3" aria-hidden="true" />
                      )}
                      {isHardware ? 'Hardware Verified' : 'Manual Tracking'}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--sg-text-secondary)]">
                    {record.sourceCardId
                      ? `Card: ${record.sourceCardName ?? record.workoutName} (v${record.sourceCardVersion ?? 1}) · `
                      : ''}
                    {record.exercises && record.exercises.length > 1
                      ? `${record.exercises.length} exercises`
                      : record.machineName}{' '}
                    · {record.category} ·{' '}
                    {new Date(record.completedAt).toLocaleString(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between md:justify-end gap-4 shrink-0">
                  <span className="text-xs font-mono tabular-nums text-[var(--sg-text-primary)]">
                    {record.completedSetsCount} sets
                    {(record.skippedSetsCount ?? 0) > 0 ? ` (${record.skippedSetsCount} skipped)` : ''} ·{' '}
                    {record.totalReps} reps · {formatWeight(record.totalVolumeKg, settings.unit)} ·{' '}
                    {formatDuration(record.durationSeconds)}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedSession(record)}
                  >
                    View Details
                  </Button>
                </div>
              </Card>
            );
          })}

          {hasMore && (
            <div className="pt-2 flex justify-center">
              <Button
                variant="outline"
                size="md"
                loading={loadingMore}
                onClick={handleLoadMore}
              >
                Load Older Sessions
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Session Detail Modal */}
      <Modal
        open={Boolean(selectedSession)}
        onClose={() => setSelectedSession(null)}
        title={selectedSession?.workoutName ?? 'Workout Detail'}
        description={
          selectedSession
            ? `${selectedSession.executionMode === 'hardware' ? 'Hardware Verified' : 'Manual Tracking'} · ${formatDuration(selectedSession.durationSeconds)} · ${formatWeight(selectedSession.totalVolumeKg, settings.unit)}`
            : undefined
        }
        footer={
          <Button variant="primary" onClick={() => setSelectedSession(null)}>
            Close
          </Button>
        }
      >
        {selectedSession && (
          <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
            {selectedSession.sourceCardId && (
              <p className="text-xs text-[var(--sg-text-secondary)]">
                Workout Card:{' '}
                <strong className="text-[var(--sg-text-primary)]">
                  {selectedSession.sourceCardName ?? selectedSession.workoutName} (v
                  {selectedSession.sourceCardVersion ?? 1})
                </strong>
                {(selectedSession.skippedSetsCount ?? 0) > 0
                  ? ` · ${selectedSession.skippedSetsCount} skipped sets excluded`
                  : ''}
              </p>
            )}
            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-2.5">
                <p className="text-[var(--sg-text-secondary)]">Sets Done</p>
                <p className="mt-1 text-sm font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
                  {selectedSession.completedSetsCount}
                </p>
              </div>
              <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-2.5">
                <p className="text-[var(--sg-text-secondary)]">Total Reps</p>
                <p className="mt-1 text-sm font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
                  {selectedSession.totalReps}
                </p>
              </div>
              <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-2.5">
                <p className="text-[var(--sg-text-secondary)]">Peak Weight</p>
                <p className="mt-1 text-sm font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
                  {formatWeight(selectedSession.maxWeightKg, settings.unit)}
                </p>
              </div>
            </div>

            {selectedSession.exercises && selectedSession.exercises.length > 0 ? (
              <div className="space-y-3">
                {selectedSession.exercises.map((ex, idx) => (
                  <div
                    key={`${ex.exerciseId}-${idx}`}
                    className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--sg-text-primary)]">
                        {ex.exerciseName}
                      </span>
                      <span className="font-mono tabular-nums text-[var(--sg-text-secondary)]">
                        {formatWeight(ex.totalVolumeKg, settings.unit)} vol
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {ex.sets.map((s) => (
                        <div
                          key={`${ex.exerciseId}-s-${s.pinNumber}`}
                          className="flex items-center justify-between text-xs text-[var(--sg-text-secondary)]"
                        >
                          <span>
                            Set {s.setNumber} (Pin {s.pinNumber})
                          </span>
                          <span className="font-mono tabular-nums text-[var(--sg-text-primary)]">
                            {formatWeight(s.actualWeightKg ?? s.targetWeightKg, settings.unit)} ×{' '}
                            {s.actualReps ?? s.targetReps} reps
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {selectedSession.pins.map((pin) => (
                  <div
                    key={pin.pinNumber}
                    className="flex items-center justify-between rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3.5 py-2.5 text-sm"
                  >
                    <span>Pin {pin.pinNumber}</span>
                    <span className="font-mono tabular-nums">
                      {pin.enabled
                        ? `${formatWeight(pin.weightKg, settings.unit)} × ${pin.targetReps} reps`
                        : 'Disabled'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
