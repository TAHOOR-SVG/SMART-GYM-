import React, { useState } from 'react';
import { Bell, Cpu, Info, KeyRound, Lock, Palette, Scale } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { PageHeader } from '../../components/common/PageHeader';
import { useAppState } from '../../hooks/useAppState';
import { useAuth } from '../../hooks/useAuth';
import { ThemeMode, WeightUnit } from '../../types';

export default function SettingsPage() {
  const { user, requestPasswordReset } = useAuth();
  const {
    settings,
    settingsLoading,
    settingsSaving,
    settingsError,
    updateSettings,
    updateNotificationSettings,
    updatePrivacySettings,
    updateDeviceSettings,
    pushToast,
  } = useAppState();
  const [sendingReset, setSendingReset] = useState(false);

  const handleThemeChange = async (theme: ThemeMode) => {
    try {
      await updateSettings({ theme });
      pushToast({
        title: 'Theme saved',
        description: `Switched surface theme to ${theme}.`,
        variant: 'info',
      });
    } catch {
      // Rollback & error toast handled in useAppState
    }
  };

  const handleUnitChange = async (unit: WeightUnit) => {
    try {
      await updateSettings({ unit });
      pushToast({
        title: 'Measurement unit saved',
        description: `All weights now display in ${unit.toUpperCase()}.`,
        variant: 'info',
      });
    } catch {
      // Rollback & error toast handled in useAppState
    }
  };

  const handleNotificationToggle = async (
    partial: Parameters<typeof updateNotificationSettings>[0]
  ) => {
    try {
      await updateNotificationSettings(partial);
    } catch {
      // Rollback & error toast handled in useAppState
    }
  };

  const handleDeviceUpdate = async (partial: Parameters<typeof updateDeviceSettings>[0]) => {
    try {
      await updateDeviceSettings(partial);
    } catch {
      // Rollback & error toast handled in useAppState
    }
  };

  const handlePrivacyToggle = async (partial: Parameters<typeof updatePrivacySettings>[0]) => {
    try {
      await updatePrivacySettings(partial);
    } catch {
      // Rollback & error toast handled in useAppState
    }
  };

  const handleSendPasswordReset = async () => {
    const email = user?.email;
    if (!email) {
      pushToast({
        title: 'No account email found',
        description: 'Sign in with an email-backed account to request a password reset.',
        variant: 'error',
      });
      return;
    }

    setSendingReset(true);
    try {
      await requestPasswordReset(email);
      pushToast({
        title: 'Password reset email sent',
        description: `Check ${email} for Firebase password reset instructions.`,
        variant: 'success',
      });
    } catch (error) {
      pushToast({
        title: 'Reset request failed',
        description: error instanceof Error ? error.message : 'Unable to send reset email.',
        variant: 'error',
      });
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Configure visual theme, weight units, notifications, privacy, and ESP32-C3 preferences synced to Cloud Firestore."
      />

      {settingsError && (
        <ErrorState title="Settings Sync Error" message={settingsError} />
      )}

      {settingsLoading ? (
        <LoadingState rows={4} label="Loading synced preferences from Firestore" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Theme Preferences */}
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Palette className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                  Theme Preferences
                </h2>
              </div>
              {settingsSaving && (
                <span className="text-xs text-[var(--sg-text-secondary)]">Saving...</span>
              )}
            </div>
            <p className="text-xs text-[var(--sg-text-secondary)]">
              Choose the surface contrast profile across all SmartGym screens.
            </p>
            <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="Theme mode">
              {(
                [
                  { id: 'obsidian', label: 'Obsidian' },
                  { id: 'charcoal', label: 'Charcoal' },
                  { id: 'light', label: 'Light Studio' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleThemeChange(option.id)}
                  className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    settings.theme === option.id
                      ? 'bg-[#E63946] text-white border-[#E63946]'
                      : 'bg-[var(--sg-bg-secondary)] text-[var(--sg-text-secondary)] border-[var(--sg-border)] hover:text-[var(--sg-text-primary)]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </Card>

          {/* Units */}
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Scale className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                Weight Units
              </h2>
            </div>
            <p className="text-xs text-[var(--sg-text-secondary)]">
              Machine resistance increments automatically convert between kilograms and pounds.
            </p>
            <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Weight unit">
              {(
                [
                  { id: 'kg', label: 'Kilograms (kg)' },
                  { id: 'lb', label: 'Pounds (lb)' },
                ] as const
              ).map((unit) => (
                <button
                  key={unit.id}
                  type="button"
                  onClick={() => handleUnitChange(unit.id)}
                  className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    settings.unit === unit.id
                      ? 'bg-[#E63946] text-white border-[#E63946]'
                      : 'bg-[var(--sg-bg-secondary)] text-[var(--sg-text-secondary)] border-[var(--sg-border)] hover:text-[var(--sg-text-primary)]'
                  }`}
                >
                  {unit.label}
                </button>
              ))}
            </div>
          </Card>

          {/* Notifications */}
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Bell className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                Notification Preferences
              </h2>
            </div>

            <div className="space-y-3">
              <label className="flex items-center justify-between gap-4 cursor-pointer min-h-[40px]">
                <span className="text-sm text-[var(--sg-text-primary)]">
                  Scheduled workout reminders
                </span>
                <input
                  type="checkbox"
                  checked={settings.notifications.workoutReminders}
                  onChange={(e) =>
                    handleNotificationToggle({ workoutReminders: e.target.checked })
                  }
                  className="h-4 w-4 rounded accent-[#E63946]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 cursor-pointer min-h-[40px]">
                <span className="text-sm text-[var(--sg-text-primary)]">
                  Rest interval countdown cue
                </span>
                <input
                  type="checkbox"
                  checked={settings.notifications.restTimerCue}
                  onChange={(e) =>
                    handleNotificationToggle({ restTimerCue: e.target.checked })
                  }
                  className="h-4 w-4 rounded accent-[#E63946]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 cursor-pointer min-h-[40px]">
                <span className="text-sm text-[var(--sg-text-primary)]">
                  Selector-pin actuation confirmation alerts
                </span>
                <input
                  type="checkbox"
                  checked={settings.notifications.pinChangeAlert}
                  onChange={(e) =>
                    handleNotificationToggle({ pinChangeAlert: e.target.checked })
                  }
                  className="h-4 w-4 rounded accent-[#E63946]"
                />
              </label>
            </div>
          </Card>

          {/* Device Settings */}
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Cpu className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                Device Settings (ESP32-C3)
              </h2>
            </div>

            <label className="flex items-center justify-between gap-4 cursor-pointer min-h-[40px]">
              <span className="text-sm text-[var(--sg-text-primary)]">
                Auto-reconnect paired controller on launch
              </span>
              <input
                type="checkbox"
                checked={settings.device.autoReconnectBle}
                onChange={(e) =>
                  handleDeviceUpdate({ autoReconnectBle: e.target.checked })
                }
                className="h-4 w-4 rounded accent-[#E63946]"
              />
            </label>

            <div className="space-y-1.5">
              <label
                htmlFor="ble-scan-timeout"
                className="block text-xs font-medium text-[var(--sg-text-secondary)]"
              >
                Discovery Scan Timeout (seconds)
              </label>
              <select
                id="ble-scan-timeout"
                value={settings.device.scanTimeoutSeconds}
                onChange={(e) =>
                  handleDeviceUpdate({ scanTimeoutSeconds: Number(e.target.value) })
                }
                className="w-full min-h-[42px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3 text-sm font-mono tabular-nums text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
              >
                <option value={10}>10 seconds</option>
                <option value={15}>15 seconds</option>
                <option value={30}>30 seconds</option>
              </select>
            </div>
          </Card>

          {/* Privacy & Account Settings */}
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                Privacy & Account Security
              </h2>
            </div>

            <label className="flex items-center justify-between gap-4 cursor-pointer min-h-[40px]">
              <span className="text-sm text-[var(--sg-text-primary)]">
                Store workout analytics for progression charts
              </span>
              <input
                type="checkbox"
                checked={settings.privacy.analyticsOptIn}
                onChange={(e) =>
                  handlePrivacyToggle({ analyticsOptIn: e.target.checked })
                }
                className="h-4 w-4 rounded accent-[#E63946]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer min-h-[40px]">
              <span className="text-sm text-[var(--sg-text-primary)]">
                Allow AI Coach to analyze completed sets (Stage 04)
              </span>
              <input
                type="checkbox"
                checked={settings.privacy.shareProgressWithCoach}
                onChange={(e) =>
                  handlePrivacyToggle({ shareProgressWithCoach: e.target.checked })
                }
                className="h-4 w-4 rounded accent-[#E63946]"
              />
            </label>

            <div className="pt-2">
              <Button
                variant="outline"
                size="sm"
                loading={sendingReset}
                onClick={handleSendPasswordReset}
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                Send Password Reset Email
              </Button>
            </div>
          </Card>

          {/* Application Info */}
          <Card padding="lg" className="space-y-3">
            <div className="flex items-center gap-2.5">
              <Info className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                Application Information
              </h2>
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4 py-1.5 border-b border-[var(--sg-border)]">
                <dt className="text-[var(--sg-text-secondary)]">Platform</dt>
                <dd className="font-medium text-[var(--sg-text-primary)]">SmartGym Web Client</dd>
              </div>
              <div className="flex justify-between gap-4 py-1.5 border-b border-[var(--sg-border)]">
                <dt className="text-[var(--sg-text-secondary)]">Build Stage</dt>
                <dd className="font-medium text-[var(--sg-text-primary)]">
                  02 — Firebase Backend Integration
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-1.5 border-b border-[var(--sg-border)]">
                <dt className="text-[var(--sg-text-secondary)]">Cloud Persistence</dt>
                <dd className="font-medium text-emerald-400">Firebase Auth & Cloud Firestore</dd>
              </div>
              <div className="flex justify-between gap-4 py-1.5">
                <dt className="text-[var(--sg-text-secondary)]">Pending Integrations</dt>
                <dd className="font-medium text-amber-400">ESP32-C3 · Gemini AI</dd>
              </div>
            </dl>
          </Card>
        </div>
      )}
    </div>
  );
}
