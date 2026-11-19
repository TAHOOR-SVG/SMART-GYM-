import React from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Cpu, Dumbbell, SlidersHorizontal, WifiOff } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { IntegrationPendingBanner } from '../../components/common/IntegrationPendingBanner';
import { SmartImage } from '../../components/common/SmartImage';
import { StatusIndicator } from '../../components/common/StatusIndicator';
import { getExerciseById, getExercisesForMachine } from '../../constants/exercises';
import { getMachineById } from '../../constants/machines';
import { useAppState } from '../../hooks/useAppState';
import { formatWeight } from '../../utils/workoutValidation';

export default function MachineDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { settings } = useAppState();

  const requestedExerciseId = searchParams.get('exercise');
  const directExercise = id ? getExerciseById(id) : undefined;
  const machine = directExercise
    ? getMachineById(directExercise.machineId)
    : id
      ? getMachineById(id)
      : undefined;

  const selectedExercise =
    (requestedExerciseId ? getExerciseById(requestedExerciseId) : undefined) ??
    directExercise ??
    (machine ? getExercisesForMachine(machine.id)[0] : undefined);

  const stationExercises = machine ? getExercisesForMachine(machine.id) : [];

  if (!machine) {
    return (
      <div className="space-y-6">
        <Link
          to="/machines"
          className="inline-flex items-center gap-2 text-sm text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Exercise & Machine Library
        </Link>
        <EmptyState
          icon={Dumbbell}
          title="Machine not found"
          description="The requested station does not exist in the current SmartGym equipment catalogue."
          action={
            <Button variant="primary" onClick={() => navigate('/machines')}>
              Return to Library
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/machines"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Exercise & Machine Library
        </Link>

        <StatusIndicator variant="warning" icon="offline" label="Device Not Connected" />
      </div>

      {/* Hero Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5">
          <Card padding="none" className="overflow-hidden h-full">
            <SmartImage
              src={machine.imageUrl}
              alt={`${machine.name} equipment view`}
              title={machine.name}
              aspectClass="aspect-[4/3] lg:h-full"
            />
          </Card>
        </div>

        <div className="lg:col-span-7 flex flex-col justify-between gap-6">
          <Card padding="lg" className="h-full flex flex-col justify-between gap-6">
            <div>
              <p className="text-xs font-medium text-[var(--sg-text-secondary)]">
                {machine.category} · {machine.controllerModel} · Machine ID: {machine.id}
              </p>
              <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold text-[var(--sg-text-primary)]">
                {machine.name}
              </h1>
              <p className="mt-3 text-sm sm:text-base text-[var(--sg-text-secondary)] leading-relaxed">
                {machine.fullDescription}
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 border-t border-[var(--sg-border)]">
                <div>
                  <h2 className="text-xs font-semibold text-[var(--sg-text-secondary)] uppercase tracking-wider">
                    Primary Muscles
                  </h2>
                  <p className="mt-1.5 text-sm font-medium text-[var(--sg-text-primary)]">
                    {machine.targetMuscles.join(' · ')}
                  </p>
                </div>
                <div>
                  <h2 className="text-xs font-semibold text-[var(--sg-text-secondary)] uppercase tracking-wider">
                    Secondary Muscles
                  </h2>
                  <p className="mt-1.5 text-sm font-medium text-[var(--sg-text-primary)]">
                    {machine.secondaryMuscles.join(' · ')}
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-5 border-t border-[var(--sg-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[var(--sg-text-secondary)]">
                  Supported Stack Range (Step: {formatWeight(machine.incrementKg, settings.unit)})
                </p>
                <p className="text-base font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
                  {formatWeight(machine.minWeightKg, settings.unit)} –{' '}
                  {formatWeight(machine.maxWeightKg, settings.unit)}
                </p>
              </div>
              <Button
                variant="primary"
                size="lg"
                onClick={() =>
                  navigate(
                    selectedExercise
                      ? `/workouts?exercise=${selectedExercise.id}`
                      : `/workouts?machine=${machine.id}`
                  )
                }
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                Configure Workout
              </Button>
            </div>
          </Card>
        </div>
      </div>

      {/* Supported Exercises on this Station */}
      {stationExercises.length > 0 && (
        <Card padding="lg" className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--sg-text-primary)]">
              Supported Exercises on {machine.name}
            </h2>
            <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5">
              Select an exercise variation to pre-load into the Workout Builder.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {stationExercises.map((ex) => (
              <div
                key={ex.id}
                className={`rounded-xl border p-4 space-y-2.5 ${
                  selectedExercise?.id === ex.id
                    ? 'bg-[#E63946]/10 border-[#E63946]'
                    : 'bg-[var(--sg-bg-secondary)] border-[var(--sg-border)]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[var(--sg-text-primary)]">{ex.name}</p>
                    <p className="text-xs text-[var(--sg-text-secondary)]">
                      {ex.category} · {ex.targetMuscleGroup}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate(`/workouts?exercise=${ex.id}`)}
                  >
                    Configure
                  </Button>
                </div>
                <p className="text-xs text-[var(--sg-text-secondary)] leading-relaxed">
                  {ex.description}
                </p>
                <p className="text-xs font-mono text-[var(--sg-text-primary)]">
                  Recommended: {ex.recommended.sets} · {ex.recommended.reps} ·{' '}
                  {ex.recommended.restSeconds}s rest
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <IntegrationPendingBanner integration="hardware" />

      {/* Instructions & Pin Architecture */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padding="lg">
          <h2 className="text-lg font-semibold text-[var(--sg-text-primary)]">
            Setup & Execution Instructions
          </h2>
          <ol className="mt-4 space-y-3">
            {(selectedExercise?.instructions ?? machine.instructions).map((step, index) => (
              <li
                key={index}
                className="flex items-start gap-3 text-sm text-[var(--sg-text-secondary)]"
              >
                <span className="h-6 w-6 rounded-md bg-[var(--sg-bg-elevated)] border border-[var(--sg-border)] text-xs font-mono font-semibold text-[var(--sg-text-primary)] flex items-center justify-center shrink-0">
                  {index + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>
        </Card>

        <Card padding="lg">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[var(--sg-text-primary)]">
              Four Selector-Pin Architecture
            </h2>
            <Cpu className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-xs text-[var(--sg-text-secondary)]">
            Each pin can hold an independent target weight and repetition goal for automated set progression.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((pinNumber) => (
              <div
                key={pinNumber}
                className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--sg-text-primary)]">
                    Selector Pin {pinNumber}
                  </span>
                  <WifiOff
                    className="h-3.5 w-3.5 text-[var(--sg-text-secondary)]"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1 text-xs text-[var(--sg-text-secondary)]">
                  Manual Tracking Ready
                </p>
              </div>
            ))}
          </div>

          <div className="mt-5 pt-4 border-t border-[var(--sg-border)]">
            <h3 className="text-xs font-semibold text-[var(--sg-text-secondary)] uppercase tracking-wider">
              Supported Resistance Increments ({settings.unit})
            </h3>
            <p className="mt-2 text-xs font-mono tabular-nums text-[var(--sg-text-primary)] leading-relaxed">
              {machine.resistanceCatalogueKg
                .map((kg) => formatWeight(kg, settings.unit))
                .join(' · ')}
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
