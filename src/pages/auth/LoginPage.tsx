import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { Input } from '../../components/common/Input';
import { Modal } from '../../components/common/Modal';
import { useAuth } from '../../hooks/useAuth';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
  rememberMe: z.boolean().optional(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, profileReady, authLoading, loginWithEmail, loginWithGoogle, requestPasswordReset } =
    useAuth();

  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  const destination =
    (location.state as { from?: string } | null)?.from &&
    typeof (location.state as { from?: string }).from === 'string'
      ? (location.state as { from: string }).from
      : '/dashboard';

  useEffect(() => {
    if (!authLoading && user && profileReady) {
      navigate(destination, { replace: true });
    }
  }, [authLoading, user, profileReady, navigate, destination]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
      rememberMe: true,
    },
  });

  const onSubmit = async (data: LoginFormValues) => {
    if (submitting || googleSubmitting) return;
    setAuthError(null);
    setSubmitting(true);
    try {
      await loginWithEmail({
        email: data.email,
        password: data.password,
        rememberMe: Boolean(data.rememberMe),
      });
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (submitting || googleSubmitting) return;
    setAuthError(null);
    setGoogleSubmitting(true);
    try {
      await loginWithGoogle();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Google sign-in failed.');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleResetSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setResetError(null);
    setResetSuccess(null);

    const parsed = z.string().trim().email('Enter a valid email address.').safeParse(resetEmail);
    if (!parsed.success) {
      setResetError(parsed.error.issues[0]?.message ?? 'Enter a valid email address.');
      return;
    }

    setResetSending(true);
    try {
      await requestPasswordReset(parsed.data);
      setResetSuccess(
        `Password reset email sent to ${parsed.data}. Check your inbox and spam folder.`
      );
    } catch (error) {
      setResetError(error instanceof Error ? error.message : 'Unable to send password reset email.');
    } finally {
      setResetSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--sg-bg-main)] text-[var(--sg-text-primary)] flex flex-col justify-center px-4 py-10">
      <div className="w-full max-w-md mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back</span>
          </Link>
          <BrandLogo />
        </div>

        <Card padding="lg">
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--sg-text-primary)]">
              Sign in to SmartGym
            </h1>
            <p className="mt-1 text-sm text-[var(--sg-text-secondary)]">
              Access your cloud-synced machine profiles and workout configurations.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="athlete@smartgym.io"
              error={errors.email?.message}
              {...register('email')}
            />

            <Input
              label="Password"
              showPasswordToggle
              autoComplete="current-password"
              placeholder="Enter your password"
              error={errors.password?.message}
              {...register('password')}
            />

            <div className="flex items-center justify-between gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-sm text-[var(--sg-text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-[var(--sg-border)] bg-[var(--sg-bg-secondary)] accent-[#E63946]"
                  {...register('rememberMe')}
                />
                <span>Remember me</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setResetError(null);
                  setResetSuccess(null);
                  setForgotOpen(true);
                }}
                className="text-sm font-medium text-[#E63946] hover:text-[#FF4655] transition-colors cursor-pointer"
              >
                Forgot password?
              </button>
            </div>

            {authError && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/40 bg-red-950/30 p-3.5 flex items-start gap-2.5 text-xs text-red-200"
              >
                <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{authError}</span>
              </div>
            )}

            <Button type="submit" variant="primary" fullWidth loading={submitting}>
              Sign In
            </Button>
          </form>

          <div className="mt-5 pt-5 border-t border-[var(--sg-border)] space-y-3">
            <Button
              type="button"
              variant="secondary"
              fullWidth
              loading={googleSubmitting}
              onClick={handleGoogleSignIn}
            >
              Continue with Google
            </Button>

            <p className="text-center text-sm text-[var(--sg-text-secondary)] pt-1">
              New to SmartGym?{' '}
              <Link to="/signup" className="font-semibold text-[#E63946] hover:text-[#FF4655]">
                Create an account
              </Link>
            </p>
          </div>
        </Card>
      </div>

      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset Password"
        description="Enter your account email and Firebase will send a password reset link."
      >
        <form onSubmit={handleResetSubmit} className="space-y-4">
          <Input
            label="Account Email"
            type="email"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
            placeholder="athlete@smartgym.io"
            error={resetError ?? undefined}
          />
          {resetSuccess && (
            <div
              role="status"
              className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-start gap-2 text-xs text-emerald-300"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{resetSuccess}</span>
            </div>
          )}
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setForgotOpen(false)}>
              Close
            </Button>
            <Button type="submit" variant="primary" loading={resetSending}>
              Send Reset Email
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
