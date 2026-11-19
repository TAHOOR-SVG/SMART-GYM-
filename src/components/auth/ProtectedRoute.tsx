import React, { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { BrandLogo } from '../common/BrandLogo';
import { Button } from '../common/Button';
import { LoadingState } from '../common/LoadingState';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const {
    user,
    authLoading,
    profileReady,
    profileSetupError,
    retryProfileSetup,
    logout,
  } = useAuth();
  const [retrying, setRetrying] = useState(false);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[var(--sg-bg-main)] text-[var(--sg-text-primary)] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md space-y-6">
          <div className="flex justify-center">
            <BrandLogo />
          </div>
          <LoadingState rows={3} label="Verifying SmartGym session" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  if (profileSetupError && !profileReady) {
    return (
      <div className="min-h-screen bg-[var(--sg-bg-main)] text-[var(--sg-text-primary)] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-[var(--sg-bg-card)] border border-[var(--sg-border)] p-6 space-y-4 text-center">
          <div className="h-12 w-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mx-auto">
            <AlertTriangle className="h-6 w-6 text-amber-400" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold">Complete Your Profile Setup</h1>
          <p className="text-sm text-[var(--sg-text-secondary)]">
            Your authentication session is active, but we could not finish loading your Firestore profile: {profileSetupError}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Button
              variant="primary"
              fullWidth
              loading={retrying}
              onClick={async () => {
                setRetrying(true);
                try {
                  await retryProfileSetup();
                } finally {
                  setRetrying(false);
                }
              }}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry Profile Setup
            </Button>
            <Button variant="outline" fullWidth onClick={() => void logout()}>
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!profileReady) {
    return (
      <div className="min-h-screen bg-[var(--sg-bg-main)] text-[var(--sg-text-primary)] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md space-y-6">
          <div className="flex justify-center">
            <BrandLogo />
          </div>
          <LoadingState rows={3} label="Loading your SmartGym profile" />
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
