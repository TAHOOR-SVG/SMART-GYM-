import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  CheckCircle2,
  Copy,
  Cpu,
  KeyRound,
  Link2,
  PlugZap,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusIndicator } from '../../components/common/StatusIndicator';
import { MACHINE_CATALOGUE, getMachineById } from '../../constants/machines';
import { useAppState } from '../../hooks/useAppState';
import {
  completeDevicePairing,
  connectDevice,
  disconnectDevice,
  initDevicePairing,
  sendPinCommand,
  triggerDeviceEmergencyStop,
  unpairDevice,
} from '../../services/hardwareService';
import { HardwareDeviceSnapshot, PinNumber } from '../../types';
import { formatWeight } from '../../utils/workoutValidation';

function isDeviceSimulated(device: HardwareDeviceSnapshot | null): boolean {
  if (!device) return false;
  return Boolean(
    device.sensors.simulated ||
      device.sensors.telemetrySource === 'WOKWI_SIMULATION' ||
      device.firmwareVersion.toLowerCase().includes('wokwi-sim')
  );
}

function getStatusBadgeProps(device: HardwareDeviceSnapshot | null): {
  variant: 'success' | 'warning' | 'danger' | 'neutral';
  icon: 'success' | 'offline' | 'info';
  label: string;
} {
  if (!device) {
    return { variant: 'neutral', icon: 'offline', label: 'NOT_PAIRED' };
  }
  const simulated = isDeviceSimulated(device);
  switch (device.status) {
    case 'ONLINE':
      return {
        variant: device.actuatorVerified && !simulated ? 'success' : 'warning',
        icon: 'success',
        label: simulated
          ? 'ONLINE · SIMULATED'
          : device.actuatorVerified
            ? 'ONLINE · VERIFIED'
            : 'ONLINE · TELEMETRY ONLY',
      };
    case 'CONNECTING':
      return { variant: 'warning', icon: 'info', label: 'CONNECTING' };
    case 'SAFETY_LOCKED':
      return { variant: 'danger', icon: 'offline', label: 'SAFETY_LOCKED' };
    case 'ERROR':
      return { variant: 'danger', icon: 'offline', label: 'ERROR' };
    default:
      return { variant: 'warning', icon: 'offline', label: 'OFFLINE' };
  }
}

export default function MachineControlPage() {
  const {
    hardwareDevices,
    hardwareLoading,
    hardwareError,
    refreshHardwareDevices,
    settings,
    pushToast,
  } = useAppState();

  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [pinTargetWeights, setPinTargetWeights] = useState<Record<PinNumber, number>>({
    1: 20,
    2: 25,
    3: 30,
    4: 35,
  });

  // Pairing Wizard State
  const [pairModalOpen, setPairModalOpen] = useState(false);
  const [pairMachineId, setPairMachineId] = useState('lat-pulldown');
  const [pairDeviceName, setPairDeviceName] = useState('SmartGym Lat Pulldown ESP32');
  const [pairingChallenge, setPairingChallenge] = useState<{
    pairingCode: string;
    expiresAt: string;
    machineId: string;
    deviceName: string;
  } | null>(null);
  const [deviceIdInput, setDeviceIdInput] = useState('esp32c3-lat-01');
  const [firmwareInput, setFirmwareInput] = useState('0.4.0-esp32c3');
  const [pairingBusy, setPairingBusy] = useState(false);
  const [pairingFormError, setPairingFormError] = useState<string | null>(null);
  const [issuedSecretModal, setIssuedSecretModal] = useState<{
    deviceId: string;
    deviceSecret: string;
  } | null>(null);

  const [actionBusy, setActionBusy] = useState(false);
  const [unpairConfirmDevice, setUnpairConfirmDevice] = useState<HardwareDeviceSnapshot | null>(
    null
  );

  useEffect(() => {
    if (hardwareDevices.length === 0) {
      setSelectedDeviceId('');
      return;
    }
    if (!hardwareDevices.some((d) => d.deviceId === selectedDeviceId)) {
      setSelectedDeviceId(hardwareDevices[0].deviceId);
    }
  }, [hardwareDevices, selectedDeviceId]);

  const activeDevice = useMemo(
    () => hardwareDevices.find((d) => d.deviceId === selectedDeviceId) ?? null,
    [hardwareDevices, selectedDeviceId]
  );

  const activeMachine = useMemo(
    () =>
      getMachineById(activeDevice?.machineId ?? pairMachineId) ?? MACHINE_CATALOGUE[0],
    [activeDevice?.machineId, pairMachineId]
  );

  // Keep pin target weights aligned with the active machine's resistance catalogue
  useEffect(() => {
    const cat = activeMachine.resistanceCatalogueKg;
    setPinTargetWeights({
      1: cat[Math.min(2, cat.length - 1)],
      2: cat[Math.min(4, cat.length - 1)],
      3: cat[Math.min(6, cat.length - 1)],
      4: cat[Math.min(8, cat.length - 1)],
    });
  }, [activeMachine.id]);

  const badge = getStatusBadgeProps(activeDevice);
  const simulatedTelemetry = isDeviceSimulated(activeDevice);

  const handleGeneratePairingCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPairingBusy(true);
    setPairingFormError(null);
    try {
      const challenge = await initDevicePairing({
        machineId: pairMachineId,
        deviceName: pairDeviceName,
      });
      setPairingChallenge(challenge);
    } catch (err) {
      setPairingFormError(
        err instanceof Error ? err.message : 'Unable to generate pairing challenge.'
      );
    } finally {
      setPairingBusy(false);
    }
  };

  const handleCompletePairing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairingChallenge) return;
    setPairingBusy(true);
    setPairingFormError(null);
    try {
      const result = await completeDevicePairing({
        pairingCode: pairingChallenge.pairingCode,
        deviceId: deviceIdInput.trim(),
        firmwareVersion: firmwareInput.trim() || undefined,
        deviceName: pairDeviceName.trim() || undefined,
      });
      setPairModalOpen(false);
      setPairingChallenge(null);
      setSelectedDeviceId(result.device.deviceId);
      setIssuedSecretModal({
        deviceId: result.device.deviceId,
        deviceSecret: result.deviceSecret,
      });
      await refreshHardwareDevices();
      pushToast({
        title: 'ESP32-C3 paired successfully',
        description: `${result.device.deviceName} bound to your account (currently offline until heartbeat).`,
        variant: 'success',
      });
    } catch (err) {
      setPairingFormError(err instanceof Error ? err.message : 'Device pairing failed.');
    } finally {
      setPairingBusy(false);
    }
  };

  const handleConnectToggle = async () => {
    if (!activeDevice) return;
    setActionBusy(true);
    try {
      if (activeDevice.status === 'ONLINE' || activeDevice.status === 'CONNECTING') {
        await disconnectDevice(activeDevice.deviceId);
        pushToast({
          title: 'Controller disconnected',
          description: 'Any queued commands were safely aborted.',
          variant: 'info',
        });
      } else {
        await connectDevice(activeDevice.deviceId);
        pushToast({
          title: 'Awaiting ESP32-C3 heartbeat',
          description: 'Controller will transition to ONLINE once authenticated heartbeats arrive.',
          variant: 'info',
        });
      }
      await refreshHardwareDevices();
    } catch (err) {
      pushToast({
        title: 'Connection update failed',
        description: err instanceof Error ? err.message : 'Unable to update controller state.',
        variant: 'error',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleEmergencyStop = async () => {
    if (!activeDevice) {
      pushToast({
        title: 'No paired ESP32-C3 controller',
        description: 'Pair a controller first. Physical E-Stop switches always cut motor power directly.',
        variant: 'warning',
      });
      return;
    }
    setActionBusy(true);
    try {
      await triggerDeviceEmergencyStop(
        activeDevice.deviceId,
        'Emergency Stop triggered from Machine Control panel.'
      );
      await refreshHardwareDevices();
      pushToast({
        title: 'Safety Lock Engaged (E-Stop)',
        description: 'All queued pin commands aborted. Motor actuation disabled.',
        variant: 'error',
      });
    } catch (err) {
      pushToast({
        title: 'E-Stop trigger failed',
        description: err instanceof Error ? err.message : 'Unable to lock controller.',
        variant: 'error',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handlePinRequest = async (pinNumber: PinNumber) => {
    if (!activeDevice) {
      pushToast({
        title: 'No ESP32-C3 Paired',
        description: 'Pair and connect a physical ESP32-C3 controller before sending pin commands.',
        variant: 'warning',
      });
      return;
    }

    if (!activeDevice.safety.safeToActuate) {
      pushToast({
        title: `Pin ${pinNumber} Blocked by Safety Interlock`,
        description:
          activeDevice.safety.blockingReasons[0] ??
          'Hardware safety gates are not satisfied. No physical pin movement occurred.',
        variant: 'warning',
      });
      return;
    }

    const weightKg = pinTargetWeights[pinNumber];
    setActionBusy(true);
    try {
      const result = await sendPinCommand({
        deviceId: activeDevice.deviceId,
        pinNumber,
        weightKg,
        targetReps: 8,
      });
      await refreshHardwareDevices();
      pushToast({
        title: `Pin ${pinNumber} command queued`,
        description: `Requested ${formatWeight(weightKg, settings.unit)} (Command ${result.command.commandId}). Awaiting physical verification.`,
        variant: 'info',
      });
    } catch (err) {
      pushToast({
        title: `Pin ${pinNumber} Blocked by Safety Interlock`,
        description:
          err instanceof Error
            ? err.message
            : 'Safety gate rejected command. No physical pin movement occurred.',
        variant: 'error',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmUnpair = async () => {
    if (!unpairConfirmDevice) return;
    setActionBusy(true);
    try {
      await unpairDevice(unpairConfirmDevice.deviceId);
      setUnpairConfirmDevice(null);
      await refreshHardwareDevices();
      pushToast({
        title: 'Controller unpaired',
        description: 'Device ownership binding removed from your account.',
        variant: 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Unpair failed',
        description: err instanceof Error ? err.message : 'Unable to unpair device.',
        variant: 'error',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const safetyRows = activeDevice
    ? [
        { label: 'ESP32-C3 Online & Fresh Heartbeat (<12s)', ok: activeDevice.safety.checks.deviceOnlineAndFresh },
        { label: 'Emergency Stop Released (NC Loop Closed)', ok: activeDevice.safety.checks.eStopReleased },
        { label: 'Weight Stack Resting at Base (ToF Confirmed)', ok: activeDevice.safety.checks.weightStackAtRest },
        { label: 'Zero Cable Tension / No Active Motion (MPU6050)', ok: activeDevice.safety.checks.noActiveCableTension },
        { label: 'Actuator GPIO & Driver Bench-Verified', ok: activeDevice.safety.checks.actuatorPinsVerified },
        { label: 'Sensors Healthy & Position Calibrated', ok: activeDevice.safety.checks.sensorsHealthyAndCalibrated },
        { label: 'Motor Current (<1.8A) & Thermal Safe', ok: activeDevice.safety.checks.motorWithinThermalAndCurrentLimits },
        { label: 'No Conflicting Command In Flight', ok: activeDevice.safety.checks.noConflictingCommandInFlight },
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Machine Control & Telemetry"
        subtitle="Pair your ESP32-C3 controller, inspect physical safety interlocks, and verify selector-pin state."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusIndicator variant={badge.variant} icon={badge.icon} label={badge.label} />
            <Button
              variant="secondary"
              size="sm"
              loading={hardwareLoading}
              onClick={() => void refreshHardwareDevices()}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setPairingChallenge(null);
                setPairingFormError(null);
                setPairModalOpen(true);
              }}
            >
              <Link2 className="h-4 w-4" aria-hidden="true" />
              Pair ESP32-C3
            </Button>
          </div>
        }
      />

      {hardwareError && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-950/25 px-4 py-3 text-xs text-red-300"
        >
          {hardwareError}
        </div>
      )}

      {!activeDevice ? (
        <EmptyState
          icon={Cpu}
          title="No ESP32-C3 controller paired"
          description="Pair an ESP32-C3 machine controller using a challenge code to view live MPU6050/ToF telemetry and safety interlocks. Workouts remain fully available in Manual Tracking Mode."
          action={
            <Button
              variant="primary"
              onClick={() => {
                setPairingChallenge(null);
                setPairingFormError(null);
                setPairModalOpen(true);
              }}
            >
              <Link2 className="h-4 w-4" aria-hidden="true" />
              Pair ESP32-C3 Controller
            </Button>
          }
        />
      ) : (
        <>
          {/* Device Selector + Live Connection + E-Stop Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card padding="lg" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="paired-device-select"
                  className="text-xs font-semibold text-[var(--sg-text-secondary)] uppercase tracking-wider"
                >
                  Paired Controller ({hardwareDevices.length})
                </label>
                <button
                  type="button"
                  onClick={() => setUnpairConfirmDevice(activeDevice)}
                  className="inline-flex items-center gap-1 text-xs text-red-400 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Unpair
                </button>
              </div>
              <select
                id="paired-device-select"
                value={activeDevice.deviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3.5 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
              >
                {hardwareDevices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.deviceName} ({d.deviceId}) — {d.status}
                  </option>
                ))}
              </select>
              <p className="text-xs text-[var(--sg-text-secondary)]">
                Machine: <span className="text-[var(--sg-text-primary)] font-medium">{activeMachine.name}</span> · FW{' '}
                <span className="font-mono">{activeDevice.firmwareVersion}</span>
              </p>
            </Card>

            <Card padding="lg" className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[var(--sg-text-secondary)] uppercase tracking-wider">
                  Live Link & Heartbeat
                </p>
                {activeDevice.status === 'ONLINE' ? (
                  <Wifi className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                ) : (
                  <WifiOff className="h-4 w-4 text-amber-400" aria-hidden="true" />
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-lg font-bold text-[var(--sg-text-primary)]">
                    {activeDevice.status}
                  </p>
                  <p className="text-xs text-[var(--sg-text-secondary)] font-mono">
                    RSSI: {activeDevice.wifiRssiDbm !== null ? `${activeDevice.wifiRssiDbm} dBm` : 'N/A'} · Last ping:{' '}
                    {activeDevice.lastHeartbeatAt
                      ? new Date(activeDevice.lastHeartbeatAt).toLocaleTimeString()
                      : 'Never'}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={actionBusy}
                  onClick={handleConnectToggle}
                >
                  <PlugZap className="h-4 w-4" aria-hidden="true" />
                  {activeDevice.status === 'ONLINE' || activeDevice.status === 'CONNECTING'
                    ? 'Disconnect'
                    : 'Connect'}
                </Button>
              </div>
              <p className="text-xs text-[var(--sg-text-secondary)] truncate">
                Last verified op:{' '}
                <span className="text-[var(--sg-text-primary)]">
                  {activeDevice.lastConfirmedOperation ?? 'None recorded'}
                </span>
              </p>
            </Card>

            <Card
              padding="lg"
              className="border-red-500/40 bg-red-950/15 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-red-400 uppercase tracking-wider">
                    Safety Interlock
                  </p>
                  <h2 className="mt-1 text-base font-bold text-[var(--sg-text-primary)]">
                    {activeDevice.eStopEngaged
                      ? 'Emergency Stop ENGAGED'
                      : 'Emergency Stop Ready'}
                  </h2>
                  {activeDevice.safetyLockReason && (
                    <p className="mt-1 text-xs text-red-300">{activeDevice.safetyLockReason}</p>
                  )}
                </div>
                <AlertOctagon className="h-5 w-5 text-[#E63946] shrink-0" aria-hidden="true" />
              </div>
              <Button
                variant="danger"
                fullWidth
                loading={actionBusy}
                onClick={handleEmergencyStop}
              >
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                Engage Software Safety Lock
              </Button>
            </Card>
          </div>

          {/* Actuator Unverified / Safety Blocker Banner */}
          {!activeDevice.safety.safeToActuate && (
            <div
              role="status"
              className="rounded-xl border border-amber-500/35 bg-amber-950/20 px-4 py-3.5 flex items-start gap-3"
            >
              <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs space-y-1">
                <p className="font-semibold text-[var(--sg-text-primary)]">
                  Motor Actuation Safety-Locked ({activeDevice.safety.blockingReasons.length} blockers)
                </p>
                <p className="text-[var(--sg-text-secondary)]">
                  {activeDevice.safety.blockingReasons[0]}
                </p>
              </div>
            </div>
          )}

          {/* Requested vs Verified 4-Pin Matrix */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-[var(--sg-text-primary)]">
                Four-Pin Requested vs. Physical Verified State
              </h2>
              <span className="text-xs font-mono text-[var(--sg-text-secondary)]">
                Current Physical Pin: {activeDevice.currentPin ?? 'Unknown'} · Requested Pin:{' '}
                {activeDevice.requestedPin ?? 'None'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {([1, 2, 3, 4] as PinNumber[]).map((pinNumber) => {
                const pinState = activeDevice.pins[pinNumber - 1];
                return (
                  <Card key={pinNumber} padding="md" className="space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-[var(--sg-border)]">
                      <div className="flex items-center gap-2">
                        <Cpu className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
                        <h3 className="text-sm font-bold text-[var(--sg-text-primary)]">
                          Selector Pin {pinNumber}
                        </h3>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          pinState.engaged
                            ? 'text-emerald-400'
                            : 'text-[var(--sg-text-secondary)]'
                        }`}
                      >
                        {pinState.engaged ? 'VERIFIED ACTIVE' : 'Disengaged'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-2.5">
                        <p className="text-[var(--sg-text-secondary)]">Requested</p>
                        <p className="mt-0.5 font-mono font-bold text-[var(--sg-text-primary)]">
                          {pinState.requestedWeightKg !== null
                            ? formatWeight(pinState.requestedWeightKg, settings.unit)
                            : '—'}
                        </p>
                      </div>
                      <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-2.5">
                        <p className="text-[var(--sg-text-secondary)]">Physical Verified</p>
                        <p className="mt-0.5 font-mono font-bold text-[var(--sg-text-primary)]">
                          {pinState.verifiedWeightKg !== null
                            ? formatWeight(pinState.verifiedWeightKg, settings.unit)
                            : 'Unknown'}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor={`manual-pin-${pinNumber}-weight`}
                        className="block text-xs text-[var(--sg-text-secondary)]"
                      >
                        Target Resistance ({settings.unit})
                      </label>
                      <select
                        id={`manual-pin-${pinNumber}-weight`}
                        value={pinTargetWeights[pinNumber]}
                        onChange={(e) =>
                          setPinTargetWeights((prev) => ({
                            ...prev,
                            [pinNumber]: Number(e.target.value),
                          }))
                        }
                        className="w-full min-h-[42px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-sm font-mono tabular-nums text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
                      >
                        {activeMachine.resistanceCatalogueKg.map((kg) => (
                          <option key={kg} value={kg}>
                            {formatWeight(kg, settings.unit)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <Button
                      variant={activeDevice.safety.safeToActuate ? 'primary' : 'secondary'}
                      fullWidth
                      size="sm"
                      loading={actionBusy}
                      onClick={() => void handlePinRequest(pinNumber)}
                    >
                      Request Pin {pinNumber} Engage
                    </Button>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Sensors & 8-Point Safety Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <Card padding="lg" className="lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--sg-border)]">
                <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                  8-Point Hardware Safety Interlocks
                </h2>
                <ShieldCheck
                  className={`h-5 w-5 ${
                    activeDevice.safety.safeToActuate ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                  aria-hidden="true"
                />
              </div>
              <div className="space-y-2">
                {safetyRows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-3 rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 py-2.5 text-xs"
                  >
                    <span className="text-[var(--sg-text-primary)]">{row.label}</span>
                    {row.ok ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-400 shrink-0">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        PASS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-400 shrink-0">
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        BLOCKED
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            <Card padding="lg" className="lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--sg-border)]">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                    {simulatedTelemetry ? 'Simulated Sensor Telemetry' : 'Live Sensor Telemetry'}
                  </h2>
                  {simulatedTelemetry && (
                    <span className="rounded bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] font-mono font-semibold text-amber-300">
                      SIMULATED · WOKWI
                    </span>
                  )}
                </div>
                <Activity className="h-5 w-5 text-[#E63946]" aria-hidden="true" />
              </div>

              {simulatedTelemetry && (
                <div
                  role="note"
                  className="rounded-lg border border-amber-500/35 bg-amber-950/20 px-3 py-2 text-xs text-amber-200"
                >
                  Values below are generated by Wokwi virtual peripherals (MPU6050, potentiometer ToF, and virtual E-Stop) — not physical hardware measurements.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3.5 space-y-1.5">
                  <p className="font-semibold text-[var(--sg-text-primary)]">
                    {simulatedTelemetry ? 'MPU6050 IMU (Simulated)' : 'MPU6050 IMU'}
                  </p>
                  <p className="font-mono text-amber-300">{activeDevice.sensors.mpu6050.status}</p>
                  <p className="text-[var(--sg-text-secondary)]">
                    Accel: {activeDevice.sensors.mpu6050.accelMagnitudeG.toFixed(2)} g
                  </p>
                  <p className="text-[var(--sg-text-secondary)]">
                    Phase: {activeDevice.sensors.mpu6050.repPhase} ({activeDevice.sensors.mpu6050.repCount} reps)
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3.5 space-y-1.5">
                  <p className="font-semibold text-[var(--sg-text-primary)]">
                    {simulatedTelemetry ? 'VL53L0X ToF (Simulated)' : 'VL53L0X ToF'}
                  </p>
                  <p className="font-mono text-amber-300">{activeDevice.sensors.tof.status}</p>
                  <p className="text-[var(--sg-text-secondary)]">
                    Dist: {activeDevice.sensors.tof.distanceMm ?? '—'} mm
                  </p>
                  <p className="text-[var(--sg-text-secondary)]">
                    Stack: {activeDevice.sensors.tof.stackAtRest ? 'At Rest' : 'Unconfirmed/Lifted'}
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3.5 space-y-1.5">
                  <p className="font-semibold text-[var(--sg-text-primary)]">Position Sensor</p>
                  <p className="font-mono text-amber-300">
                    {activeDevice.sensors.positionFeedback.status}
                  </p>
                  <p className="text-[var(--sg-text-secondary)]">
                    Mode: {activeDevice.sensors.positionFeedback.mode}
                  </p>
                  <p className="text-[var(--sg-text-secondary)]">
                    Motor: {activeDevice.sensors.positionFeedback.motorCurrentMa} mA
                  </p>
                </div>
              </div>

              {/* Recent Commands & Error Log */}
              <div className="space-y-3 pt-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--sg-text-secondary)]">
                  Command Acknowledgements ({activeDevice.recentCommands.length})
                </h3>
                {activeDevice.recentCommands.length === 0 ? (
                  <p className="text-xs text-[var(--sg-text-secondary)]">
                    No pin commands dispatched yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {activeDevice.recentCommands.slice(0, 6).map((cmd) => (
                      <div
                        key={cmd.commandId}
                        className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 py-2 text-xs flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--sg-text-primary)] truncate">
                            Pin {cmd.pinNumber} · {formatWeight(cmd.requestedWeightKg, settings.unit)}
                          </p>
                          <p className="text-[11px] text-[var(--sg-text-secondary)] truncate">
                            {cmd.reason || cmd.commandId}
                          </p>
                        </div>
                        <span className="font-mono text-[11px] font-semibold text-[#E63946] shrink-0">
                          {cmd.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {activeDevice.errorLogs.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-red-400">
                      Controller Fault Log ({activeDevice.errorLogs.length})
                    </h3>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {activeDevice.errorLogs.slice(0, 5).map((err) => (
                        <div
                          key={err.id}
                          className="rounded-lg bg-red-950/20 border border-red-500/30 px-3 py-2 text-xs"
                        >
                          <p className="font-mono font-semibold text-red-300">
                            [{err.severity}] {err.code} · {err.module}
                          </p>
                          <p className="text-[var(--sg-text-secondary)] mt-0.5">{err.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </Card>
          </div>
        </>
      )}

      {/* Pairing Wizard Modal */}
      <Modal
        open={pairModalOpen}
        onClose={() => setPairModalOpen(false)}
        title="Pair ESP32-C3 Machine Controller"
        description="Bind a physical SmartGym ESP32-C3 unit strictly to your authenticated account."
      >
        {!pairingChallenge ? (
          <form onSubmit={handleGeneratePairingCode} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="pair-machine-select" className="block text-xs font-medium text-[var(--sg-text-secondary)]">
                Target Gym Machine
              </label>
              <select
                id="pair-machine-select"
                value={pairMachineId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setPairMachineId(nextId);
                  const m = getMachineById(nextId);
                  if (m) setPairDeviceName(`${m.name} ESP32-C3`);
                }}
                className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-sm text-[var(--sg-text-primary)]"
              >
                {MACHINE_CATALOGUE.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pair-device-name" className="block text-xs font-medium text-[var(--sg-text-secondary)]">
                Controller Label
              </label>
              <input
                id="pair-device-name"
                type="text"
                required
                minLength={2}
                maxLength={48}
                value={pairDeviceName}
                onChange={(e) => setPairDeviceName(e.target.value)}
                className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-sm text-[var(--sg-text-primary)]"
              />
            </div>

            {pairingFormError && (
              <p role="alert" className="text-xs text-red-400">
                {pairingFormError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setPairModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={pairingBusy}>
                Generate Pairing Code
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleCompletePairing} className="space-y-4">
            <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[#E63946]/50 p-4 text-center space-y-1">
              <p className="text-xs text-[var(--sg-text-secondary)]">One-Time Challenge Code</p>
              <p className="text-2xl font-mono font-bold tracking-widest text-[#E63946]">
                {pairingChallenge.pairingCode}
              </p>
              <p className="text-[11px] text-[var(--sg-text-secondary)]">
                Expires at {new Date(pairingChallenge.expiresAt).toLocaleTimeString()}
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pair-device-id" className="block text-xs font-medium text-[var(--sg-text-secondary)]">
                ESP32-C3 Hardware Device ID
              </label>
              <input
                id="pair-device-id"
                type="text"
                required
                pattern="[a-zA-Z0-9_\-]{4,64}"
                value={deviceIdInput}
                onChange={(e) => setDeviceIdInput(e.target.value)}
                placeholder="e.g. esp32c3-lat-01"
                className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 font-mono text-sm text-[var(--sg-text-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pair-firmware-ver" className="block text-xs font-medium text-[var(--sg-text-secondary)]">
                Firmware Version (optional)
              </label>
              <input
                id="pair-firmware-ver"
                type="text"
                value={firmwareInput}
                onChange={(e) => setFirmwareInput(e.target.value)}
                className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 font-mono text-sm text-[var(--sg-text-primary)]"
              />
            </div>

            {pairingFormError && (
              <p role="alert" className="text-xs text-red-400">
                {pairingFormError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setPairingChallenge(null)}>
                Back
              </Button>
              <Button type="submit" variant="primary" loading={pairingBusy}>
                Verify & Bind Controller
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* One-time NVS Secret Provisioning Modal */}
      <Modal
        open={Boolean(issuedSecretModal)}
        onClose={() => setIssuedSecretModal(null)}
        title="Provision ESP32-C3 NVS Credentials"
        description="Save this per-device HMAC secret into ESP32-C3 NVS now. It is shown once and never stored in plaintext in Firestore."
        footer={
          <Button variant="primary" onClick={() => setIssuedSecretModal(null)}>
            I Saved This Secret
          </Button>
        }
      >
        {issuedSecretModal && (
          <div className="space-y-3 text-xs">
            <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3 space-y-2.5">
              <div className="flex items-center gap-2 font-semibold text-[var(--sg-text-primary)]">
                <KeyRound className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
                <span>Device ID: {issuedSecretModal.deviceId}</span>
              </div>
              <p className="font-mono break-all text-emerald-300 bg-black/30 p-2 rounded">
                {issuedSecretModal.deviceSecret}
              </p>
              <div className="space-y-1">
                <p className="font-medium text-[var(--sg-text-secondary)]">
                  Serial Monitor Command (115200 baud)
                </p>
                <p className="font-mono break-all text-amber-300 bg-black/30 p-2 rounded">
                  {`PAIR ${issuedSecretModal.deviceId} ${issuedSecretModal.deviceSecret}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard?.writeText(issuedSecretModal.deviceSecret);
                    pushToast({ title: 'Device secret copied', variant: 'success' });
                  }}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy Device Secret
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard?.writeText(
                      `PAIR ${issuedSecretModal.deviceId} ${issuedSecretModal.deviceSecret}`
                    );
                    pushToast({ title: 'Serial PAIR command copied', variant: 'success' });
                  }}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy PAIR Command
                </Button>
              </div>
            </div>
            <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3 space-y-1 text-[var(--sg-text-secondary)]">
              <p className="font-semibold text-[var(--sg-text-primary)]">Physical ESP32-C3 Setup</p>
              <p>
                1. If Wi-Fi was not set at build time, send{' '}
                <span className="font-mono text-[var(--sg-text-primary)]">WIFI YourSSID|YourPassword</span>{' '}
                in Serial Monitor.
              </p>
              <p>
                2. Paste the <span className="font-mono text-[var(--sg-text-primary)]">PAIR</span> command
                above and press Enter. The board immediately begins sending signed HTTPS heartbeats.
              </p>
            </div>
          </div>
        )}
      </Modal>

      {/* Unpair Confirmation Modal */}
      <Modal
        open={Boolean(unpairConfirmDevice)}
        onClose={() => setUnpairConfirmDevice(null)}
        title="Unpair ESP32-C3 Controller?"
        description="Removes ownership binding and revokes the device's active HMAC session."
        footer={
          <>
            <Button variant="ghost" onClick={() => setUnpairConfirmDevice(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={actionBusy} onClick={() => void handleConfirmUnpair()}>
              Confirm Unpair
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--sg-text-secondary)]">
          Controller <strong className="text-[var(--sg-text-primary)]">{unpairConfirmDevice?.deviceName}</strong> will be disconnected and removed from your paired controllers.
        </p>
      </Modal>
    </div>
  );
}
