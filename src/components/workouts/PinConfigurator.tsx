import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { Machine, PinValidationError, SelectorPinConfig, WeightUnit } from '../../types';
import { formatWeight } from '../../utils/workoutValidation';

interface PinConfiguratorProps {
  pin: SelectorPinConfig;
  machine: Machine;
  unit: WeightUnit;
  error?: PinValidationError;
  onChange: (updated: SelectorPinConfig) => void;
}

export function PinConfigurator({
  pin,
  machine,
  unit,
  error,
  onChange,
}: PinConfiguratorProps) {
  const weights = machine.resistanceCatalogueKg;
  const currentWeightIndex = weights.indexOf(pin.weightKg);

  const stepWeight = (delta: number) => {
    const baseIndex = currentWeightIndex >= 0 ? currentWeightIndex : 0;
    const nextIndex = Math.min(weights.length - 1, Math.max(0, baseIndex + delta));
    onChange({ ...pin, weightKg: weights[nextIndex] });
  };

  const stepReps = (delta: number) => {
    const current = Number.isFinite(pin.targetReps) ? pin.targetReps : 1;
    const next = Math.min(50, Math.max(1, current + delta));
    onChange({ ...pin, targetReps: next });
  };

  return (
    <div
      className={`rounded-xl border p-4 sm:p-5 transition-colors ${
        pin.enabled
          ? 'bg-[var(--sg-bg-card)] border-[var(--sg-border)]'
          : 'bg-[var(--sg-bg-secondary)]/70 border-[var(--sg-border)]/60 opacity-70'
      }`}
    >
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--sg-border)]">
        <div className="flex items-center gap-2.5">
          <span className="h-7 w-7 rounded-lg bg-[#E63946]/15 border border-[#E63946]/35 text-xs font-mono font-bold text-[#E63946] flex items-center justify-center">
            P{pin.pinNumber}
          </span>
          <div>
            <h3 className="text-sm font-semibold text-[var(--sg-text-primary)]">
              Selector Pin {pin.pinNumber}
            </h3>
            <p className="text-xs text-[var(--sg-text-secondary)]">
              {pin.enabled ? 'Active in workout sequence' : 'Disabled for this session'}
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 cursor-pointer select-none min-h-[40px]">
          <input
            type="checkbox"
            checked={pin.enabled}
            onChange={(e) => onChange({ ...pin, enabled: e.target.checked })}
            aria-label={`Enable Selector Pin ${pin.pinNumber}`}
            className="h-4 w-4 rounded border-[var(--sg-border)] bg-[var(--sg-bg-secondary)] accent-[#E63946] cursor-pointer"
          />
          <span className="text-xs font-medium text-[var(--sg-text-primary)]">
            {pin.enabled ? 'Enabled' : 'Disabled'}
          </span>
        </label>
      </div>

      <div className="mt-4 space-y-4">
        {/* Weight Selector */}
        <div className="space-y-1.5">
          <label
            htmlFor={`pin-${pin.pinNumber}-weight`}
            className="block text-xs font-medium text-[var(--sg-text-secondary)]"
          >
            Target Resistance ({unit})
          </label>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!pin.enabled || currentWeightIndex <= 0}
              onClick={() => stepWeight(-1)}
              aria-label={`Decrease Pin ${pin.pinNumber} weight`}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>

            <select
              id={`pin-${pin.pinNumber}-weight`}
              disabled={!pin.enabled}
              value={pin.weightKg}
              onChange={(e) => onChange({ ...pin, weightKg: Number(e.target.value) })}
              className={`flex-1 min-h-[42px] rounded-lg bg-[var(--sg-bg-secondary)] border px-3 text-sm font-mono tabular-nums text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946] disabled:opacity-50 ${
                error?.weightError ? 'border-red-500' : 'border-[var(--sg-border)]'
              }`}
            >
              {weights.map((kg) => (
                <option key={kg} value={kg}>
                  {formatWeight(kg, unit)}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!pin.enabled || currentWeightIndex >= weights.length - 1}
              onClick={() => stepWeight(1)}
              aria-label={`Increase Pin ${pin.pinNumber} weight`}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          {error?.weightError && (
            <p role="alert" className="text-xs text-red-400">
              {error.weightError}
            </p>
          )}
        </div>

        {/* Repetitions Input */}
        <div className="space-y-1.5">
          <label
            htmlFor={`pin-${pin.pinNumber}-reps`}
            className="block text-xs font-medium text-[var(--sg-text-secondary)]"
          >
            Target Repetitions (1–50)
          </label>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!pin.enabled || pin.targetReps <= 1}
              onClick={() => stepReps(-1)}
              aria-label={`Decrease Pin ${pin.pinNumber} reps`}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>

            <input
              id={`pin-${pin.pinNumber}-reps`}
              type="number"
              min={1}
              max={50}
              step={1}
              disabled={!pin.enabled}
              value={Number.isNaN(pin.targetReps) ? '' : pin.targetReps}
              onChange={(e) => {
                const raw = e.target.value;
                onChange({
                  ...pin,
                  targetReps: raw === '' ? Number.NaN : Number(raw),
                });
              }}
              aria-invalid={error?.repsError ? 'true' : 'false'}
              className={`flex-1 min-w-0 min-h-[42px] rounded-lg bg-[var(--sg-bg-secondary)] border px-3 text-center text-sm font-mono tabular-nums text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946] disabled:opacity-50 ${
                error?.repsError ? 'border-red-500' : 'border-[var(--sg-border)]'
              }`}
            />

            <button
              type="button"
              disabled={!pin.enabled || pin.targetReps >= 50}
              onClick={() => stepReps(1)}
              aria-label={`Increase Pin ${pin.pinNumber} reps`}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] text-[var(--sg-text-primary)] hover:bg-[var(--sg-bg-elevated)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          {error?.repsError && (
            <p role="alert" className="text-xs text-red-400">
              {error.repsError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
