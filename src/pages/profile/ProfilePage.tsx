import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Cpu,
  HelpCircle,
  LogOut,
  Save,
  Shield,
  User,
  WifiOff,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { ErrorState } from '../../components/common/ErrorState';
import { Input } from '../../components/common/Input';
import { LoadingState } from '../../components/common/LoadingState';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { useAppState } from '../../hooks/useAppState';
import { useAuth } from '../../hooks/useAuth';
import { FitnessGoals } from '../../types';

export default function ProfilePage() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const {
    profile,
    profileLoading,
    profileSaving,
    profileError,
    saveUserProfileAndGoals,
    hardwareStatus,
    pushToast,
  } = useAppState();

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [goals, setGoals] = useState<FitnessGoals>(profile.goals);
  const [nameError, setNameError] = useState<string | undefined>();
  const [saveError, setSaveError] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setGoals(profile.goals);
  }, [profile.displayName, profile.goals]);

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaveError(null);
    if (displayName.trim().length < 2) {
      setNameError('Display name must be at least 2 characters.');
      return;
    }
    setNameError(undefined);

    try {
      await saveUserProfileAndGoals({
        displayName: displayName.trim(),
        goals,
      });
      pushToast({
        title: 'Profile preferences saved',
        description: 'Your athlete profile and goals are synced to Firestore.',
        variant: 'success',
      });
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Unable to save profile preferences.';
      setSaveError(msg);
      pushToast({
        title: 'Profile update failed',
        description: msg,
        variant: 'error',
      });
    }
  };

  const handleConfirmLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setLogoutOpen(false);
      navigate('/login', { replace: true });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sign out right now.';
      pushToast({
        title: 'Sign-out failed',
        description: msg,
        variant: 'error',
      });
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Athlete Profile"
        subtitle="Manage your SmartGym identity, training goals, and hardware pairing overview."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setHelpOpen(true)}>
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
              Help & Support
            </Button>
            <Button variant="danger" size="sm" onClick={() => setLogoutOpen(true)}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Logout
            </Button>
          </>
        }
      />

      {profileError && (
        <ErrorState title="Firestore Profile Error" message={profileError} />
      )}

      {profileLoading ? (
        <LoadingState rows={4} label="Loading athlete profile from Firestore" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Identity Summary Card */}
          <Card padding="lg" className="lg:col-span-4 space-y-5">
            <div className="flex items-center gap-4">
              {profile.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={profile.displayName}
                  className="h-16 w-16 rounded-2xl object-cover border border-[#E63946]/40 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="h-16 w-16 rounded-2xl bg-[#E63946]/15 border border-[#E63946]/40 flex items-center justify-center text-[#E63946] shrink-0">
                  <User className="h-7 w-7" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-[var(--sg-text-primary)] truncate">
                  {profile.displayName}
                </h2>
                <p className="text-xs text-[var(--sg-text-secondary)] truncate">
                  {profile.email ?? 'Signed-in Athlete'}
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--sg-border)] space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--sg-text-secondary)]">Account Sync</span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Firebase Synced
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--sg-text-secondary)]">Email Verification</span>
                <span
                  className={`text-xs font-medium ${
                    profile.emailVerified ? 'text-emerald-400' : 'text-[var(--sg-text-secondary)]'
                  }`}
                >
                  {profile.emailVerified ? 'Verified' : 'Unverified'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--sg-text-secondary)]">Connected Device</span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sg-text-primary)]">
                  <WifiOff className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  {hardwareStatus.connectionState === 'disconnected' ? 'Not Paired' : 'Paired'}
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--sg-border)] space-y-2.5">
              <Button
                variant="secondary"
                fullWidth
                size="sm"
                onClick={() => navigate('/settings')}
              >
                <Shield className="h-4 w-4" aria-hidden="true" />
                Account & Privacy Settings
              </Button>
              <Button
                variant="outline"
                fullWidth
                size="sm"
                onClick={() => navigate('/machine-control')}
              >
                <Cpu className="h-4 w-4" aria-hidden="true" />
                Inspect ESP32-C3 Status
              </Button>
            </div>
          </Card>

          {/* Goals & Preferences Form */}
          <Card padding="lg" className="lg:col-span-8">
            <form onSubmit={handleSaveProfile} className="space-y-6">
              <div className="pb-4 border-b border-[var(--sg-border)]">
                <h2 className="text-lg font-semibold text-[var(--sg-text-primary)]">
                  Personal Fitness Goals & Preferences
                </h2>
                <p className="text-xs text-[var(--sg-text-secondary)] mt-0.5">
                  Customize how SmartGym frames your dashboard goals and workout staging.
                </p>
              </div>

              {saveError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400"
                >
                  {saveError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Display Name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  error={nameError}
                />

                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-primary-goal"
                    className="block text-sm font-medium text-[var(--sg-text-primary)]"
                  >
                    Primary Fitness Goal
                  </label>
                  <select
                    id="profile-primary-goal"
                    value={goals.primaryGoal}
                    onChange={(e) =>
                      setGoals((prev) => ({
                        ...prev,
                        primaryGoal: e.target.value as FitnessGoals['primaryGoal'],
                      }))
                    }
                    className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3.5 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
                  >
                    <option value="Strength">Strength</option>
                    <option value="Hypertrophy">Hypertrophy</option>
                    <option value="Endurance">Endurance</option>
                    <option value="General Fitness">General Fitness</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-weekly-sessions"
                    className="block text-sm font-medium text-[var(--sg-text-primary)]"
                  >
                    Weekly Target Sessions (1–7)
                  </label>
                  <input
                    id="profile-weekly-sessions"
                    type="number"
                    min={1}
                    max={7}
                    value={goals.weeklyTargetSessions}
                    onChange={(e) =>
                      setGoals((prev) => ({
                        ...prev,
                        weeklyTargetSessions: Math.min(7, Math.max(1, Number(e.target.value) || 1)),
                      }))
                    }
                    className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3.5 text-sm font-mono tabular-nums text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-training-split"
                    className="block text-sm font-medium text-[var(--sg-text-primary)]"
                  >
                    Preferred Training Split
                  </label>
                  <select
                    id="profile-training-split"
                    value={goals.preferredSplit}
                    onChange={(e) =>
                      setGoals((prev) => ({ ...prev, preferredSplit: e.target.value }))
                    }
                    className="w-full min-h-[44px] rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-3.5 text-sm text-[var(--sg-text-primary)] focus:outline-none focus:border-[#E63946]"
                  >
                    <option value="Upper / Lower">Upper / Lower</option>
                    <option value="Push / Pull / Legs">Push / Pull / Legs</option>
                    <option value="Full Body">Full Body</option>
                    <option value="Body Part Split">Body Part Split</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={goals.warmUpReminder}
                    onChange={(e) =>
                      setGoals((prev) => ({ ...prev, warmUpReminder: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-[var(--sg-border)] bg-[var(--sg-bg-secondary)] accent-[#E63946]"
                  />
                  <span className="text-sm text-[var(--sg-text-primary)]">
                    Include Pin 1 warm-up set reminder in workout configuration
                  </span>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={goals.autoProgressionOptIn}
                    onChange={(e) =>
                      setGoals((prev) => ({ ...prev, autoProgressionOptIn: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-[var(--sg-border)] bg-[var(--sg-bg-secondary)] accent-[#E63946]"
                  />
                  <span className="text-sm text-[var(--sg-text-primary)]">
                    Opt in to AI Coach reviewable weight progression proposals
                  </span>
                </label>
              </div>

              <div className="pt-4 border-t border-[var(--sg-border)] flex justify-end">
                <Button type="submit" variant="primary" loading={profileSaving}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save Profile Preferences
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Help & Support Modal */}
      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="SmartGym Help & Support"
        footer={
          <Button variant="primary" onClick={() => setHelpOpen(false)}>
            Close
          </Button>
        }
      >
        <div className="space-y-4 text-sm text-[var(--sg-text-secondary)] leading-relaxed">
          <div>
            <h3 className="font-semibold text-[var(--sg-text-primary)]">
              How does four-pin resistance work?
            </h3>
            <p className="mt-1">
              SmartGym machines feature four motorized selector pins controlled via ESP32-C3. You can configure and save up to four weight and rep targets in the Workout Configuration page.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[var(--sg-text-primary)]">
              What features are currently active vs. upcoming?
            </h3>
            <p className="mt-1">
              Firebase Authentication and Cloud Firestore persistence for your profile, workout configurations, plans, sessions, and history are active alongside ESP32-C3 hardware pairing/safety telemetry and the Gemini AI Fitness Coach. Physical motor energization remains hardware-interlocked until bench-verified.
            </p>
          </div>
        </div>
      </Modal>

      {/* Logout Confirmation Modal */}
      <Modal
        open={logoutOpen}
        onClose={() => {
          if (!loggingOut) setLogoutOpen(false);
        }}
        title="Sign Out of SmartGym?"
        description="End your authenticated session on this device."
        footer={
          <>
            <Button variant="ghost" onClick={() => setLogoutOpen(false)} disabled={loggingOut}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleConfirmLogout} loading={loggingOut}>
              Sign Out
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--sg-text-secondary)]">
          Your saved workouts, profile goals, and settings remain safely stored in Cloud Firestore for your next sign-in.
        </p>
      </Modal>
    </div>
  );
}
