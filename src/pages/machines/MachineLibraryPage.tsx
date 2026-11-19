import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Clock, Dumbbell, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { SmartImage } from '../../components/common/SmartImage';
import { StatusIndicator } from '../../components/common/StatusIndicator';
import {
  EXERCISE_CATALOGUE,
  getCategoryCountMap,
} from '../../constants/exercises';
import { MUSCLE_CATEGORIES } from '../../constants/machines';
import { useAppState } from '../../hooks/useAppState';
import { Exercise, MuscleCategory } from '../../types';
import { formatWeight } from '../../utils/workoutValidation';

export default function MachineLibraryPage() {
  const navigate = useNavigate();
  const { settings } = useAppState();
  const [selectedCategory, setSelectedCategory] = useState<'All' | MuscleCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewExercise, setPreviewExercise] = useState<Exercise | null>(null);

  const categoryCounts = useMemo(() => getCategoryCountMap(), []);

  const filteredExercises = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EXERCISE_CATALOGUE.filter((ex) => {
      const matchesCategory =
        selectedCategory === 'All' || ex.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.machineName.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q) ||
        ex.targetMuscleGroup.toLowerCase().includes(q) ||
        ex.secondaryMuscles.some((m) => m.toLowerCase().includes(q)) ||
        ex.description.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, searchQuery]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Exercise & Machine Library"
        subtitle="Browse SmartGym exercises across all 7 muscle categories, inspect supported pin resistance stacks, and build routines."
        actions={
          <Button variant="primary" size="sm" onClick={() => navigate('/workouts')}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Open Workout Builder
          </Button>
        }
      />

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0"
          role="tablist"
          aria-label="Filter exercises by muscle group"
        >
          {MUSCLE_CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(category)}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E63946] text-white'
                    : 'bg-[var(--sg-bg-card)] text-[var(--sg-text-secondary)] border border-[var(--sg-border)] hover:text-[var(--sg-text-primary)]'
                }`}
              >
                {category} ({categoryCounts[category]})
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-80">
          <label htmlFor="exercise-search" className="sr-only">
            Search exercises or machines
          </label>
          <Search
            className="h-4 w-4 text-[var(--sg-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="exercise-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search exercise, machine, or muscle..."
            className="w-full min-h-[42px] rounded-lg bg-[var(--sg-bg-card)] border border-[var(--sg-border)] pl-10 pr-3.5 text-sm text-[var(--sg-text-primary)] placeholder:text-[var(--sg-text-secondary)]/60 focus:outline-none focus:border-[#E63946]"
          />
        </div>
      </div>

      {/* Exercise & Machine Catalogue Grid */}
      {filteredExercises.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title="No matching exercises found"
          description="Try clearing your search term or switching back to all muscle groups."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredExercises.map((ex) => (
            <Card key={ex.id} padding="none" className="overflow-hidden flex flex-col">
              <SmartImage
                src={ex.imageUrl}
                alt={`${ex.name} on ${ex.machineName}`}
                title={ex.name}
                aspectClass="aspect-[4/3]"
              />
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--sg-text-secondary)]">
                    <span>
                      {ex.category} · {ex.machineName}
                    </span>
                    <span className="font-mono tabular-nums">
                      +{formatWeight(ex.incrementKg, settings.unit)} step
                    </span>
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-[var(--sg-text-primary)]">
                    {ex.name}
                  </h2>
                  <p className="mt-1 text-xs font-medium text-[#E63946]">
                    Target: {ex.targetMuscleGroup}
                  </p>
                  <p className="mt-2 text-sm text-[var(--sg-text-secondary)] leading-relaxed">
                    {ex.description}
                  </p>
                </div>

                <div className="space-y-3 pt-4 border-t border-[var(--sg-border)]">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono tabular-nums text-[var(--sg-text-primary)]">
                      {formatWeight(ex.minWeightKg, settings.unit)} –{' '}
                      {formatWeight(ex.maxWeightKg, settings.unit)} · {ex.availablePins} Pins
                    </span>
                    <span className="inline-flex items-center gap-1 text-[var(--sg-text-secondary)]">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {ex.recommended.restSeconds}s rest
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setPreviewExercise(ex)}
                    >
                      Guide & Specs
                    </Button>

                    <div className="flex items-center gap-2">
                      <Link to={`/machines/${ex.machineId}?exercise=${ex.id}`}>
                        <Button variant="ghost" size="sm">
                          Station
                        </Button>
                      </Link>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => navigate(`/workouts?exercise=${ex.id}`)}
                      >
                        Configure
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Exercise Detail Modal */}
      <Modal
        open={Boolean(previewExercise)}
        onClose={() => setPreviewExercise(null)}
        title={previewExercise?.name ?? 'Exercise Guide'}
        description={
          previewExercise
            ? `${previewExercise.machineName} · ${previewExercise.category} · ID: ${previewExercise.id}`
            : undefined
        }
        footer={
          previewExercise && (
            <>
              <Button variant="ghost" onClick={() => setPreviewExercise(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  const targetId = previewExercise.id;
                  setPreviewExercise(null);
                  navigate(`/workouts?exercise=${targetId}`);
                }}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                Build Workout with Exercise
              </Button>
            </>
          )
        }
      >
        {previewExercise && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3.5 text-xs">
              <div>
                <span className="text-[var(--sg-text-secondary)]">Target Muscle</span>
                <p className="mt-0.5 font-semibold text-[var(--sg-text-primary)]">
                  {previewExercise.targetMuscleGroup}
                </p>
              </div>
              <div>
                <span className="text-[var(--sg-text-secondary)]">Secondary Muscles</span>
                <p className="mt-0.5 font-semibold text-[var(--sg-text-primary)]">
                  {previewExercise.secondaryMuscles.join(', ')}
                </p>
              </div>
              <div>
                <span className="text-[var(--sg-text-secondary)]">Resistance Stack</span>
                <p className="mt-0.5 font-mono tabular-nums text-[var(--sg-text-primary)]">
                  {formatWeight(previewExercise.minWeightKg, settings.unit)} –{' '}
                  {formatWeight(previewExercise.maxWeightKg, settings.unit)} (
                  {formatWeight(previewExercise.incrementKg, settings.unit)} steps)
                </p>
              </div>
              <div>
                <span className="text-[var(--sg-text-secondary)]">Recommended Protocol</span>
                <p className="mt-0.5 font-semibold text-[var(--sg-text-primary)]">
                  {previewExercise.recommended.sets} · {previewExercise.recommended.reps} ·{' '}
                  {previewExercise.recommended.restSeconds}s rest
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[var(--sg-text-secondary)] uppercase tracking-wider">
                Execution Instructions
              </h3>
              <ol className="mt-2 space-y-2">
                {previewExercise.instructions.map((step, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-xs text-[var(--sg-text-secondary)]">
                    <span className="h-5 w-5 rounded bg-[var(--sg-bg-elevated)] border border-[var(--sg-border)] text-[11px] font-mono font-semibold text-[var(--sg-text-primary)] flex items-center justify-center shrink-0">
                      {i + 1}
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3 text-xs text-[var(--sg-text-secondary)]">
              <span className="font-semibold text-[var(--sg-text-primary)]">Coaching Note: </span>
              {previewExercise.recommended.coachingNote} (Tempo: {previewExercise.recommended.tempo})
            </div>

            <div className="flex items-center justify-between pt-1">
              <StatusIndicator variant="neutral" icon="offline" label="ESP32-C3 Offline · Manual Mode Ready" />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
