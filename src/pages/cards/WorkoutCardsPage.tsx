import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  Clock,
  Copy,
  Edit3,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
} from 'lucide-react';
import { WorkoutCardFormModal } from '../../components/cards/WorkoutCardFormModal';
import { WorkoutCardPreviewModal } from '../../components/cards/WorkoutCardPreviewModal';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { useAppState } from '../../hooks/useAppState';
import {
  ExecutionMode,
  WorkoutCard,
  WorkoutCategory,
  WorkoutConfig,
} from '../../types';
import {
  CardSortOption,
  CardStatusFilter,
  filterAndSortWorkoutCards,
  getCardSummaryStats,
} from '../../utils/workoutCards';
import { formatWeight } from '../../utils/workoutValidation';

const CATEGORY_FILTER_OPTIONS: ReadonlyArray<'All' | WorkoutCategory> = [
  'All',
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

const STATUS_TABS: ReadonlyArray<{ id: CardStatusFilter; label: string }> = [
  { id: 'active', label: 'Active' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'draft', label: 'Drafts' },
  { id: 'archived', label: 'Archived' },
  { id: 'all', label: 'All' },
];

export default function WorkoutCardsPage() {
  const navigate = useNavigate();
  const {
    workoutCards,
    cardsLoading,
    cardsMutating,
    cardsError,
    createWorkoutCard,
    createCardFromWorkout,
    updateWorkoutCard,
    duplicateWorkoutCard,
    archiveWorkoutCard,
    restoreWorkoutCard,
    toggleFavoriteWorkoutCard,
    deleteWorkoutCard,
    savedConfigs,
    activeSession,
    startWorkoutSession,
    sessionMutating,
    hardwareDevices,
    settings,
    pushToast,
  } = useAppState();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | WorkoutCategory>('All');
  const [statusFilter, setStatusFilter] = useState<CardStatusFilter>('active');
  const [sortBy, setSortBy] = useState<CardSortOption>('recent');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<WorkoutCard | null>(null);
  const [previewCard, setPreviewCard] = useState<WorkoutCard | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkoutCard | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const counts = useMemo(
    () => ({
      active: workoutCards.filter((c) => c.status === 'active').length,
      favorites: workoutCards.filter((c) => c.isFavorite && c.status !== 'archived').length,
      draft: workoutCards.filter((c) => c.status === 'draft').length,
      archived: workoutCards.filter((c) => c.status === 'archived').length,
      all: workoutCards.length,
    }),
    [workoutCards]
  );

  const filteredCards = useMemo(
    () =>
      filterAndSortWorkoutCards(workoutCards, {
        search,
        category: categoryFilter,
        status: statusFilter,
        sortBy,
      }),
    [workoutCards, search, categoryFilter, statusFilter, sortBy]
  );

  const handleOpenCreate = () => {
    setEditingCard(null);
    setFormModalOpen(true);
  };

  const handleOpenEdit = (card: WorkoutCard) => {
    setEditingCard(card);
    setFormModalOpen(true);
  };

  const handleSaveCard = async (cardData: WorkoutCard, isEdit: boolean) => {
    try {
      if (isEdit) {
        const updated = await updateWorkoutCard(cardData, { incrementVersion: true });
        pushToast({
          title: 'Workout card updated',
          description: `"${updated.name}" saved as version ${updated.version}.`,
          variant: 'success',
        });
        if (previewCard?.id === updated.id) {
          setPreviewCard(updated);
        }
      } else {
        const created = await createWorkoutCard(cardData);
        pushToast({
          title: 'Workout card created',
          description: `"${created.name}" is ready in My Workout Cards.`,
          variant: 'success',
        });
        if (created.status === 'draft') {
          setStatusFilter('draft');
        } else {
          setStatusFilter('active');
        }
      }
      setFormModalOpen(false);
      setEditingCard(null);
    } catch (err) {
      pushToast({
        title: isEdit ? 'Update failed' : 'Create failed',
        description: err instanceof Error ? err.message : 'Unable to save workout card.',
        variant: 'error',
      });
    }
  };

  const handleStartFromCard = async (card: WorkoutCard, executionMode: ExecutionMode) => {
    if (activeSession) {
      pushToast({
        title: 'Active session in progress',
        description: `Complete or cancel "${activeSession.workoutName}" before starting another card.`,
        variant: 'warning',
      });
      navigate('/live-workout');
      return;
    }

    try {
      await startWorkoutSession({ card, executionMode });
      setPreviewCard(null);
      navigate('/live-workout');
    } catch (err) {
      pushToast({
        title: 'Failed to start workout',
        description: err instanceof Error ? err.message : 'Unable to start workout session.',
        variant: 'error',
      });
    }
  };

  const handleDuplicate = async (card: WorkoutCard) => {
    try {
      const copy = await duplicateWorkoutCard(card);
      pushToast({
        title: 'Card duplicated',
        description: `Created "${copy.name}".`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Duplicate failed',
        description: err instanceof Error ? err.message : 'Unable to duplicate card.',
        variant: 'error',
      });
    }
  };

  const handleArchive = async (card: WorkoutCard) => {
    try {
      await archiveWorkoutCard(card.id);
      pushToast({
        title: 'Card archived',
        description: `"${card.name}" moved to Archived.`,
        variant: 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Archive failed',
        description: err instanceof Error ? err.message : 'Unable to archive card.',
        variant: 'error',
      });
    }
  };

  const handleRestore = async (card: WorkoutCard) => {
    try {
      await restoreWorkoutCard(card.id, 'active');
      pushToast({
        title: 'Card restored',
        description: `"${card.name}" restored to Active cards.`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Restore failed',
        description: err instanceof Error ? err.message : 'Unable to restore card.',
        variant: 'error',
      });
    }
  };

  const handleToggleFavorite = async (card: WorkoutCard) => {
    try {
      await toggleFavoriteWorkoutCard(card.id, !card.isFavorite);
    } catch (err) {
      pushToast({
        title: 'Favorite update failed',
        description: err instanceof Error ? err.message : 'Unable to update favorite status.',
        variant: 'error',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    try {
      await deleteWorkoutCard(target.id);
      setDeleteTarget(null);
      if (previewCard?.id === target.id) {
        setPreviewCard(null);
      }
      pushToast({
        title: 'Card deleted',
        description: `"${target.name}" was permanently removed.`,
        variant: 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete workout card.',
        variant: 'error',
      });
    }
  };

  const handleImportRoutine = async (routine: WorkoutConfig) => {
    try {
      const created = await createCardFromWorkout(routine);
      setImportModalOpen(false);
      setStatusFilter(created.status === 'draft' ? 'draft' : 'active');
      pushToast({
        title: 'Converted to Workout Card',
        description: `"${created.name}" added to My Workout Cards.`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Import failed',
        description: err instanceof Error ? err.message : 'Unable to convert routine.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Workout Cards"
        subtitle="Save reusable multi-exercise workout cards, review target pins, and launch isolated live sessions."
        actions={
          <>
            {savedConfigs.length > 0 && (
              <Button variant="secondary" size="sm" onClick={() => setImportModalOpen(true)}>
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                Import from Builder
              </Button>
            )}
            <Button variant="primary" size="md" onClick={handleOpenCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Workout Card
            </Button>
          </>
        }
      />

      {cardsError && <ErrorState title="Firestore Workout Cards Error" message={cardsError} />}

      {/* Active Session Banner */}
      {activeSession && (
        <div className="rounded-xl border border-[#E63946]/50 bg-[#E63946]/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs">
            <p className="font-semibold text-[#E63946]">
              Session In Progress · {activeSession.workoutName}
            </p>
            <p className="text-[var(--sg-text-secondary)] mt-0.5">
              {activeSession.completedSetsCount}/{activeSession.totalPlannedSets} sets completed. Resume or finish it before starting a new card.
            </p>
          </div>
          <Button variant="primary" size="sm" onClick={() => navigate('/live-workout')}>
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Open Live Session
          </Button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <Card padding="md" className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--sg-border)] pb-3">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E63946] text-white'
                    : 'bg-[var(--sg-bg-secondary)] text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)]'
                }`}
              >
                {tab.label} ({counts[tab.id]})
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <label htmlFor="cards-search-input" className="sr-only">
              Search workout cards
            </label>
            <Search
              className="h-4 w-4 text-[var(--sg-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="cards-search-input"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cards, exercises, or machines..."
              className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] pl-10 pr-3.5 text-sm text-[var(--sg-text-primary)] placeholder:text-[var(--sg-text-secondary)]/60 focus:outline-none focus:border-[#E63946]"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="cards-category-filter" className="sr-only">
              Filter by category
            </label>
            <select
              id="cards-category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | WorkoutCategory)}
              className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
            >
              {CATEGORY_FILTER_OPTIONS.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All Categories' : cat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="cards-sort-select" className="sr-only">
              Sort workout cards
            </label>
            <select
              id="cards-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as CardSortOption)}
              className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
            >
              <option value="recent">Sort: Recently Updated</option>
              <option value="lastPerformed">Sort: Last Performed</option>
              <option value="name">Sort: Name (A–Z)</option>
              <option value="duration">Sort: Longest Duration</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Cards Grid / Loading / Empty */}
      {cardsLoading ? (
        <LoadingState rows={4} label="Loading your workout cards" />
      ) : workoutCards.length === 0 ? (
        <Card padding="lg">
          <EmptyState
            icon={Layers}
            title="Create your first Workout Card"
            description="Build a repeatable workout card with ordered exercises, four-pin load pyramids, rest intervals, and per-exercise notes."
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Button variant="primary" onClick={handleOpenCreate}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create Workout Card
                </Button>
                {savedConfigs.length > 0 && (
                  <Button variant="secondary" onClick={() => setImportModalOpen(true)}>
                    Import from Builder
                  </Button>
                )}
              </div>
            }
          />
        </Card>
      ) : filteredCards.length === 0 ? (
        <Card padding="lg">
          <EmptyState
            icon={Search}
            title="No workout cards match these filters"
            description="Try clearing your search query or switching to All cards."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  setCategoryFilter('All');
                  setStatusFilter('all');
                }}
              >
                Show All Cards
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredCards.map((card) => {
            const stats = getCardSummaryStats(card);
            const lastPerformedText = card.lastPerformedAt
              ? new Date(card.lastPerformedAt).toLocaleDateString()
              : 'Never';
            return (
              <Card
                key={card.id}
                padding="md"
                className="flex flex-col justify-between gap-4 hover:border-[#E63946]/60 transition-colors"
              >
                <div className="space-y-3">
                  {/* Header row */}
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewCard(card)}
                      className="text-left min-w-0 flex-1 cursor-pointer group"
                    >
                      <h3 className="text-base font-bold text-[var(--sg-text-primary)] group-hover:text-[#E63946] transition-colors truncate">
                        {card.name}
                      </h3>
                      <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5">
                        {card.category} · v{card.version} ·{' '}
                        <span
                          className={
                            card.status === 'active'
                              ? 'text-emerald-400'
                              : card.status === 'draft'
                                ? 'text-amber-400'
                                : 'text-[var(--sg-text-secondary)]'
                          }
                        >
                          {card.status === 'active'
                            ? 'Active'
                            : card.status === 'draft'
                              ? 'Draft'
                              : 'Archived'}
                        </span>
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleFavorite(card)}
                      aria-label={
                        card.isFavorite
                          ? `Remove ${card.name} from favorites`
                          : `Favorite ${card.name}`
                      }
                      aria-pressed={card.isFavorite}
                      className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
                        card.isFavorite
                          ? 'bg-[#E63946]/15 border-[#E63946]/60 text-[#E63946]'
                          : 'bg-[var(--sg-bg-secondary)] border-[var(--sg-border)] text-[var(--sg-text-secondary)] hover:text-[#E63946]'
                      }`}
                    >
                      <Star
                        className="h-4 w-4"
                        fill={card.isFavorite ? 'currentColor' : 'none'}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {card.description && (
                    <p className="text-xs text-[var(--sg-text-secondary)] line-clamp-2 leading-relaxed">
                      {card.description}
                    </p>
                  )}

                  {/* Exercise Preview */}
                  <div className="space-y-1.5">
                    {card.exercises.slice(0, 3).map((ex, i) => {
                      const activePins = ex.pins.filter((p) => p.enabled);
                      return (
                        <div
                          key={ex.id}
                          className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="truncate text-[var(--sg-text-primary)] font-medium">
                            {i + 1}. {ex.exerciseName}
                          </span>
                          <span className="font-mono tabular-nums text-[var(--sg-text-secondary)] shrink-0">
                            {activePins.length}×{activePins[0]?.targetReps ?? 8} ·{' '}
                            {formatWeight(
                              Math.max(...activePins.map((p) => p.weightKg), 0),
                              settings.unit
                            )}
                          </span>
                        </div>
                      );
                    })}
                    {card.exercises.length > 3 && (
                      <p className="text-[11px] text-[var(--sg-text-secondary)] pl-1">
                        +{card.exercises.length - 3} more{' '}
                        {card.exercises.length - 3 === 1 ? 'exercise' : 'exercises'}
                      </p>
                    )}
                  </div>

                  {/* Metadata Metrics Row */}
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--sg-border)] text-xs font-mono tabular-nums">
                    <div>
                      <span className="block text-[10px] font-sans text-[var(--sg-text-secondary)]">
                        Duration
                      </span>
                      <span className="inline-flex items-center gap-1 text-[var(--sg-text-primary)] font-semibold">
                        <Clock className="h-3 w-3 text-[#E63946]" aria-hidden="true" />~
                        {stats.estimatedDurationMinutes}m
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-sans text-[var(--sg-text-secondary)]">
                        Volume Target
                      </span>
                      <span className="text-[var(--sg-text-primary)] font-semibold">
                        {stats.exerciseCount} ex · {stats.totalSets} sets
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-sans text-[var(--sg-text-secondary)]">
                        Last Done
                      </span>
                      <span className="text-[var(--sg-text-primary)] font-semibold truncate block">
                        {lastPerformedText}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="space-y-2 pt-2 border-t border-[var(--sg-border)]">
                  <Button
                    variant={card.status === 'active' ? 'primary' : 'secondary'}
                    size="sm"
                    className="w-full min-h-[44px]"
                    onClick={() => setPreviewCard(card)}
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    {card.status === 'active' ? 'Start Workout' : 'Preview Card'}
                  </Button>

                  <div className="grid grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(card)}
                      aria-label={`Edit ${card.name}`}
                      title="Edit card"
                      className="min-h-[44px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] cursor-pointer"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      disabled={cardsMutating}
                      onClick={() => void handleDuplicate(card)}
                      aria-label={`Duplicate ${card.name}`}
                      title="Duplicate card"
                      className="min-h-[44px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] cursor-pointer"
                    >
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    </button>

                    {card.status === 'archived' ? (
                      <button
                        type="button"
                        disabled={cardsMutating}
                        onClick={() => void handleRestore(card)}
                        aria-label={`Restore ${card.name}`}
                        title="Restore card"
                        className="min-h-[44px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] text-emerald-400 hover:bg-emerald-950/30 cursor-pointer"
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={cardsMutating}
                        onClick={() => void handleArchive(card)}
                        aria-label={`Archive ${card.name}`}
                        title="Archive card"
                        className="min-h-[44px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] text-[var(--sg-text-secondary)] hover:text-amber-400 cursor-pointer"
                      >
                        <Archive className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(card)}
                      aria-label={`Delete ${card.name}`}
                      title="Delete card"
                      className="min-h-[44px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] text-[var(--sg-text-secondary)] hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Workout Card Modal */}
      <WorkoutCardFormModal
        open={formModalOpen}
        initialCard={editingCard}
        unit={settings.unit}
        saving={cardsMutating}
        onClose={() => {
          setFormModalOpen(false);
          setEditingCard(null);
        }}
        onSave={handleSaveCard}
      />

      {/* Preview & Start Workout Modal */}
      <WorkoutCardPreviewModal
        open={Boolean(previewCard)}
        card={previewCard}
        unit={settings.unit}
        hardwareDevices={hardwareDevices}
        activeSession={activeSession}
        starting={sessionMutating}
        onClose={() => setPreviewCard(null)}
        onStartWorkout={handleStartFromCard}
        onEditCard={(c) => handleOpenEdit(c)}
        onDuplicateCard={handleDuplicate}
        onResumeActiveSession={() => {
          setPreviewCard(null);
          navigate('/live-workout');
        }}
      />

      {/* Import Routine Modal */}
      <Modal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Import Routine into My Workout Cards"
        description="Convert an existing Workout Builder routine into an editable Workout Card."
      >
        <div className="space-y-2.5">
          {savedConfigs.map((routine) => (
            <div
              key={routine.id}
              className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3.5 py-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--sg-text-primary)] truncate">
                  {routine.workoutName}
                </p>
                <p className="text-xs text-[var(--sg-text-secondary)]">
                  {(routine.exercises?.length ?? 1)} exercises ·{' '}
                  {routine.isDraft ? 'Draft' : 'Active'}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                loading={cardsMutating}
                onClick={() => void handleImportRoutine(routine)}
              >
                Import Card
              </Button>
            </div>
          ))}
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Workout Card?"
        description="This permanently removes the card from your library. Past workout history stays preserved."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={cardsMutating}
              onClick={() => void handleConfirmDelete()}
            >
              Delete Card
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--sg-text-secondary)]">
          Are you sure you want to delete{' '}
          <strong className="text-[var(--sg-text-primary)]">{deleteTarget?.name}</strong>? Any completed sessions recorded from this card remain safely archived in your Workout History.
        </p>
      </Modal>
    </div>
  );
}
