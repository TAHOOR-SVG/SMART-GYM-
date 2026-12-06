import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Copy,
  Cpu,
  Dumbbell,
  Edit3,
  Play,
  ShieldCheck,
  Star,
} from 'lucide-react';
import {
  ExecutionMode,
  HardwareDeviceSnapshot,
  WeightUnit,
  WorkoutCard,
  WorkoutSession,
} from '../../types';
import { getCardSummaryStats } from '../../utils/workoutCards';
import { formatWeight } from '../../utils/workoutValidation';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

interface WorkoutCardPreviewModalProps {
  card: WorkoutCard | null;
  open: boolean;
  unit: WeightUnit;
  hardwareDevices: HardwareDeviceSnapshot[];
  activeSession: WorkoutSession | null;
  starting: boolean;
  onClose: () => void;
  onStartWorkout: (card: WorkoutCard, mode: ExecutionMode) => Promise<void>;
  onEditCard: (card: WorkoutCard) => void;
  onDuplicateCard: (card: WorkoutCard) => Promise<void>;
  onResumeActiveSession: () => void;
}

export function WorkoutCardPreviewModal({
  card,
  open,
  unit,
  hardwareDevices,
  activeSession,
  starting,
  onClose,
  onStartWorkout,
  onEditCard,
  onDuplicateCard,
  onResumeActiveSession,
}: WorkoutCardPreviewModalProps) {
  const safeHardwareDevice = useMemo(
    () =>
      hardwareDevices.find(
        (d) => d.status === 'ONLINE' && d.safety.safeToActuate && !d.eStopEngaged
      ) ?? null,
    [hardwareDevices]
  );

  const hardwareBlockingReason = useMemo(() => {
    if (safeHardwareDevice) return null;
    if (hardwareDevices.length === 0) {
      return 'No ESP32-C3 controller paired. Pair and calibrate a station controller in Machine Control to unlock hardware-verified execution.';
    }
    const primary = hardwareDevices[0];
    if (primary.status !== 'ONLINE') {
      return `Controller "${primary.deviceName}" is ${primary.status}. Hardware-verified execution requires an online, heartbeat-fresh controller.`;
    }
    if (primary.eStopEngaged) {
      return 'Hardware Emergency Stop is engaged. Release physical E-Stop and verify sensor safety before enabling hardware mode.';
    }
    return (
      primary.safety.blockingReasons[0] ??
      'Safety interlocks are not verified (sensors/actuators unverified).'
    );
  }, [safeHardwareDevice, hardwareDevices]);

  const [executionMode, setExecutionMode] = useState<ExecutionMode>('manual');

  useEffect(() => {
    if (open) {
      setExecutionMode('manual');
    }
  }, [open, card?.id]);

  if (!card) return null;

  const stats = getCardSummaryStats(card);
  const lastPerformedLabel = card.lastPerformedAt
    ? new Date(card.lastPerformedAt).toLocaleDateString()
    : 'Not performed yet';
  const isArchived = card.status === 'archived';
  const isDraft = card.status === 'draft';

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={card.name}
      description={`${card.category} · Version ${card.version} · ${
        card.status === 'active' ? 'Active Card' : card.status === 'draft' ? 'Draft' : 'Archived'
      }`}
      footer={
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onClose();
              onEditCard(card);
            }}
          >
            <Edit3 className="h-4 w-4" aria-hidden="true" />
            Edit
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void onDuplicateCard(card)}
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            Duplicate
          </Button>
          <div className="flex-1" />
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          {activeSession ? (
            <Button variant="primary" onClick={onResumeActiveSession}>
              <Play className="h-4 w-4" aria-hidden="true" />
              Resume Active Session
            </Button>
          ) : (
            <Button
              variant="primary"
              loading={starting}
              disabled={isArchived || isDraft}
              onClick={() => void onStartWorkout(card, executionMode)}
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              {isArchived
                ? 'Restore Card to Start'
                : isDraft
                  ? 'Publish Card to Start'
                  : 'Start Workout'}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {card.description && (
          <p className="text-sm text-[var(--sg-text-secondary)] leading-relaxed">
            {card.description}
          </p>
        )}

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3">
            <p className="text-[11px] text-[var(--sg-text-secondary)]">Exercises</p>
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
              {stats.exerciseCount}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3">
            <p className="text-[11px] text-[var(--sg-text-secondary)]">Total Sets</p>
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
              {stats.totalSets}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3">
            <p className="text-[11px] text-[var(--sg-text-secondary)]">Est. Duration</p>
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[var(--sg-text-primary)]">
              ~{stats.estimatedDurationMinutes}m
            </p>
          </div>
          <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3">
            <p className="text-[11px] text-[var(--sg-text-secondary)]">Last Performed</p>
            <p className="mt-1 text-sm font-semibold font-mono tabular-nums text-[var(--sg-text-primary)] truncate">
              {lastPerformedLabel}
            </p>
          </div>
        </div>

        {/* Active session guard banner */}
        {activeSession && (
          <div
            role="status"
            className="rounded-xl border border-[#E63946]/50 bg-[#E63946]/10 p-3.5 flex items-start gap-3 text-xs"
          >
            <AlertTriangle className="h-4 w-4 text-[#E63946] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold text-[var(--sg-text-primary)]">
                Session Already Running: {activeSession.workoutName}
              </p>
              <p className="text-[var(--sg-text-secondary)] mt-0.5">
                Complete or cancel your active session before launching a different Workout Card.
              </p>
            </div>
          </div>
        )}

        {/* Ordered Exercises & Selector-Pin Breakdown */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--sg-text-secondary)]">
              Ordered Workout Sequence
            </h3>
            <span className="text-xs font-mono tabular-nums text-[var(--sg-text-secondary)]">
              {stats.totalTargetReps} planned reps · {formatWeight(stats.plannedVolumeKg, unit)}
            </span>
          </div>

          {card.exercises.map((ex, idx) => {
            const activePins = ex.pins.filter((p) => p.enabled);
            return (
              <div
                key={ex.id}
                className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-[#E63946]">
                        #{idx + 1}
                      </span>
                      <h4 className="text-sm font-bold text-[var(--sg-text-primary)]">
                        {ex.exerciseName}
                      </h4>
                    </div>
                    <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <Dumbbell className="h-3.5 w-3.5" aria-hidden="true" />
                        {ex.machineName}
                      </span>
                      <span>·</span>
                      <span>{ex.targetMuscleGroup}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {ex.restSeconds}s rest
                      </span>
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[var(--sg-text-secondary)]">
                    {activePins.length} {activePins.length === 1 ? 'set' : 'sets'}
                  </span>
                </div>

                {ex.notes && (
                  <p className="rounded-lg bg-[var(--sg-bg-card)] border border-[var(--sg-border)] px-3 py-2 text-xs text-[var(--sg-text-primary)]">
                    <span className="font-semibold text-[#E63946]">Note: </span>
                    {ex.notes}
                  </p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ex.pins.map((pin) => (
                    <div
                      key={`${ex.id}-preview-pin-${pin.pinNumber}`}
                      className={`rounded-lg border px-3 py-2 text-xs font-mono tabular-nums ${
                        pin.enabled
                          ? 'bg-[var(--sg-bg-card)] border-[var(--sg-border)] text-[var(--sg-text-primary)]'
                          : 'bg-[var(--sg-bg-main)]/40 border-[var(--sg-border)]/50 text-[var(--sg-text-secondary)] opacity-60'
                      }`}
                    >
                      <p className="text-[11px] text-[var(--sg-text-secondary)]">
                        Pin {pin.pinNumber}
                      </p>
                      {pin.enabled ? (
                        <p className="mt-0.5 font-semibold">
                          {formatWeight(pin.weightKg, unit)} × {pin.targetReps}
                        </p>
                      ) : (
                        <p className="mt-0.5">Disabled</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Execution Mode Selection */}
        {!isArchived && !isDraft && !activeSession && (
          <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--sg-text-secondary)]">
              Execution Mode
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setExecutionMode('manual')}
                aria-pressed={executionMode === 'manual'}
                className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                  executionMode === 'manual'
                    ? 'bg-[#E63946]/15 border-[#E63946]'
                    : 'bg-[var(--sg-bg-card)] border-[var(--sg-border)] hover:border-[#E63946]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--sg-text-primary)]">
                    Manual Tracking Mode
                  </span>
                  {card.isFavorite && (
                    <Star className="h-3.5 w-3.5 text-[#E63946]" aria-hidden="true" />
                  )}
                </div>
                <p className="mt-1 text-xs text-[var(--sg-text-secondary)]">
                  Log actual weights and repetitions manually set by set. Default safe mode.
                </p>
              </button>

              <button
                type="button"
                disabled={!safeHardwareDevice}
                onClick={() => {
                  if (safeHardwareDevice) setExecutionMode('hardware');
                }}
                aria-pressed={executionMode === 'hardware'}
                className={`text-left rounded-xl border p-3.5 transition-colors ${
                  !safeHardwareDevice
                    ? 'bg-[var(--sg-bg-card)]/50 border-[var(--sg-border)]/60 opacity-60 cursor-not-allowed'
                    : executionMode === 'hardware'
                      ? 'bg-emerald-950/25 border-emerald-500 cursor-pointer'
                      : 'bg-[var(--sg-bg-card)] border-[var(--sg-border)] hover:border-emerald-500/50 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-2">
                  {safeHardwareDevice ? (
                    <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Cpu className="h-4 w-4 text-[var(--sg-text-secondary)]" aria-hidden="true" />
                  )}
                  <span className="text-sm font-semibold text-[var(--sg-text-primary)]">
                    Hardware-Verified (ESP32-C3)
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--sg-text-secondary)]">
                  {safeHardwareDevice
                    ? `Ready via ${safeHardwareDevice.deviceName} (${safeHardwareDevice.firmwareVersion}).`
                    : hardwareBlockingReason}
                </p>
              </button>
            </div>
            <p className="text-[11px] text-[var(--sg-text-secondary)]">
              Starting a session creates an immutable snapshot of this card ({card.name} v{card.version}). Editing the card later will never alter this session or past logs.
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}
