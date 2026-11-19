import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Cpu, Dumbbell, Layers, MessageSquareCode } from 'lucide-react';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Button } from '../../components/common/Button';
import { useAuth } from '../../hooks/useAuth';

export default function SplashPage() {
  const navigate = useNavigate();
  const { user, profileReady, authLoading } = useAuth();
  const isAuthenticated = Boolean(user && profileReady);

  return (
    <div className="min-h-screen bg-[#080808] text-white flex flex-col">
      {/* Top Bar */}
      <header className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <BrandLogo />
        <div className="flex items-center gap-3">
          {isAuthenticated ? (
            <Button size="sm" variant="primary" onClick={() => navigate('/dashboard')}>
              Open Dashboard
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          ) : (
            <>
              <Link
                to="/login"
                className="min-h-[40px] px-4 inline-flex items-center text-sm font-medium text-zinc-300 hover:text-white transition-colors whitespace-nowrap"
              >
                Sign In
              </Link>
              <Link to="/signup">
                <Button size="sm" variant="primary">
                  Create Account
                </Button>
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Hero Section */}
      <main className="relative flex-1 flex flex-col justify-center">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <img
            src="/src/assets/images/smartgym_hero_studio_1795085143685.jpg"
            alt="SmartGym automated strength training studio"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080808] via-[#080808]/80 to-[#080808]/65" />
        </div>

        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-20">
          <div className="max-w-3xl">
            <p className="text-xs sm:text-sm font-semibold text-[#E63946]">
              Intelligent Strength Equipment Platform
            </p>
            <h1 className="mt-3 font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white text-balance leading-[1.08]">
              TRAIN SMARTER. LIFT BETTER. PROGRESS AUTOMATICALLY.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-zinc-300 max-w-2xl leading-relaxed">
              SmartGym transforms conventional selectorized weight machines into automated, ESP32-C3 controlled training stations with four-pin resistance staging and cloud-synced progression analytics.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
              {isAuthenticated ? (
                <Button
                  size="lg"
                  variant="primary"
                  onClick={() => navigate('/dashboard')}
                >
                  Continue to Dashboard
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              ) : (
                <>
                  <Button
                    size="lg"
                    variant="primary"
                    loading={authLoading}
                    onClick={() => navigate('/login')}
                  >
                    Sign In to Account
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    size="lg"
                    variant="secondary"
                    loading={authLoading}
                    onClick={() => navigate('/signup')}
                  >
                    Create Free Account
                  </Button>
                </>
              )}
            </div>
            <p className="mt-3 text-xs text-zinc-400">
              Firebase Authentication & Cloud Firestore Active · ESP32-C3 Hardware & Gemini Coach integrations scheduled for Stage 03.
            </p>
          </div>

          {/* Feature Architecture Grid */}
          <div className="mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl bg-[#181818]/90 border border-[#292929] p-5">
              <Layers className="h-5 w-5 text-[#E63946]" aria-hidden="true" />
              <h2 className="mt-3 text-sm font-semibold text-white">Four-Pin Staging</h2>
              <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                Program and save up to four independent weights and rep targets per machine in your cloud profile.
              </p>
            </div>

            <div className="rounded-xl bg-[#181818]/90 border border-[#292929] p-5">
              <Cpu className="h-5 w-5 text-[#E63946]" aria-hidden="true" />
              <h2 className="mt-3 text-sm font-semibold text-white">ESP32-C3 Control</h2>
              <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                Built around deterministic actuator commands, live status checks, and chassis E-Stop visibility.
              </p>
            </div>

            <div className="rounded-xl bg-[#181818]/90 border border-[#292929] p-5">
              <Dumbbell className="h-5 w-5 text-[#E63946]" aria-hidden="true" />
              <h2 className="mt-3 text-sm font-semibold text-white">Machine Catalogue</h2>
              <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                Machine-specific resistance stacks across Back, Chest, Shoulders, Arms, and Legs.
              </p>
            </div>

            <div className="rounded-xl bg-[#181818]/90 border border-[#292929] p-5">
              <MessageSquareCode className="h-5 w-5 text-[#E63946]" aria-hidden="true" />
              <h2 className="mt-3 text-sm font-semibold text-white">AI Fitness Coach</h2>
              <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                Sarcastic, data-driven progression guidance designed to keep your loads moving upward.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
