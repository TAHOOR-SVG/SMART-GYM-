import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { Input } from '../../components/common/Input';
import { Modal } from '../../components/common/Modal';
import { useAuth } from '../../hooks/useAuth';

const signupSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(80),
    email: z.string().trim().email('Enter a valid email address.'),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirmPassword: z.string().min(1, 'Confirm your password.'),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: 'You must accept the SmartGym Terms of Service.',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type SignupFormValues = z.infer<typeof signupSchema>;

export default function SignupPage() {
  const navigate = useNavigate();
  const { user, profileReady, authLoading, registerWithEmail, loginWithGoogle } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [signupError, setSignupError] = useState<string | null>(null);
  const [termsOpen, setTermsOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && user && profileReady) {
      navigate('/dashboard', { replace: true });
    }
  }, [authLoading, user, profileReady, navigate]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
  });

  const onSubmit = async (data: SignupFormValues) => {
    if (submitting || googleSubmitting) return;
    setSignupError(null);
    setSubmitting(true);
    try {
      await registerWithEmail({
        fullName: data.fullName,
        email: data.email,
        password: data.password,
      });
    } catch (error) {
      setSignupError(error instanceof Error ? error.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignUp = async () => {
    if (submitting || googleSubmitting) return;
    setSignupError(null);
    setGoogleSubmitting(true);
    try {
      await loginWithGoogle();
    } catch (error) {
      setSignupError(error instanceof Error ? error.message : 'Google sign-up failed.');
    } finally {
      setGoogleSubmitting(false);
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
              Create your SmartGym account
            </h1>
            <p className="mt-1 text-sm text-[var(--sg-text-secondary)]">
              Set up your athlete profile for automated strength training.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <Input
              label="Full Name"
              type="text"
              autoComplete="name"
              placeholder="Jordan Mercer"
              error={errors.fullName?.message}
              {...register('fullName')}
            />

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
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              error={errors.password?.message}
              {...register('password')}
            />

            <Input
              label="Confirm Password"
              showPasswordToggle
              autoComplete="new-password"
              placeholder="Re-enter your password"
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />

            <div className="space-y-1.5">
              <div className="flex items-start gap-2.5">
                <input
                  id="accept-terms"
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-[var(--sg-border)] bg-[var(--sg-bg-secondary)] accent-[#E63946]"
                  {...register('acceptTerms')}
                />
                <label htmlFor="accept-terms" className="text-xs text-[var(--sg-text-secondary)] leading-relaxed">
                  I agree to the{' '}
                  <button
                    type="button"
                    onClick={() => setTermsOpen(true)}
                    className="font-semibold text-[#E63946] hover:text-[#FF4655] underline cursor-pointer"
                  >
                    SmartGym Terms & Safety Guidelines
                  </button>
                  .
                </label>
              </div>
              {errors.acceptTerms && (
                <p role="alert" className="text-xs text-red-400">
                  {errors.acceptTerms.message}
                </p>
              )}
            </div>

            {signupError && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/40 bg-red-950/30 p-3.5 flex items-start gap-2.5 text-xs text-red-200"
              >
                <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{signupError}</span>
              </div>
            )}

            <Button type="submit" variant="primary" fullWidth loading={submitting}>
              Create Account
            </Button>
          </form>

          <div className="mt-5 pt-5 border-t border-[var(--sg-border)] space-y-3">
            <Button
              type="button"
              variant="secondary"
              fullWidth
              loading={googleSubmitting}
              onClick={handleGoogleSignUp}
            >
              Continue with Google
            </Button>

            <p className="text-center text-sm text-[var(--sg-text-secondary)] pt-1">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-[#E63946] hover:text-[#FF4655]">
                Sign in
              </Link>
            </p>
          </div>
        </Card>
      </div>

      <Modal
        open={termsOpen}
        onClose={() => setTermsOpen(false)}
        title="SmartGym Terms & Equipment Safety"
        footer={
          <Button variant="primary" onClick={() => setTermsOpen(false)}>
            Understood
          </Button>
        }
      >
        <div className="space-y-3 text-sm text-[var(--sg-text-secondary)] leading-relaxed">
          <p>
            SmartGym selectorized pin automation must only be used while the weight stack is fully seated at rest. Never attempt to manually override an actuated selector pin during a lift.
          </p>
          <p>
            Your account profile, workout configurations, and preferences are stored securely under your authenticated Firebase user record.
          </p>
        </div>
      </Modal>
    </div>
  );
}
