import { ArrowLeft, Compass, Home, Layers, LogIn } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Button } from '../../components/common/Button';
import { useAuth } from '../../hooks/useAuth';

export default function NotFoundPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[#080808] text-white flex flex-col">
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between border-b border-[#222222]/80">
        <button
          type="button"
          onClick={() => navigate(user ? '/dashboard' : '/')}
          className="cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E63946] rounded-lg"
          aria-label="Return to SmartGym home"
        >
          <BrandLogo />
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl bg-[#111111] border border-[#242424] p-7 sm:p-9 text-center space-y-5">
          <div className="h-14 w-14 rounded-2xl bg-[#E63946]/15 border border-[#E63946]/35 flex items-center justify-center mx-auto">
            <Compass className="h-7 w-7 text-[#E63946]" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-mono font-semibold uppercase tracking-widest text-[#E63946]">
              404 · Route Not Found
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Page not found
            </h1>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">
              No SmartGym route exists at{' '}
              <code className="rounded bg-[#1B1B1B] border border-[#2A2A2A] px-1.5 py-0.5 font-mono text-xs text-white">
                {location.pathname}
              </code>
              . Check the URL or return to an active training view.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Button
              variant="secondary"
              onClick={() => navigate(-1)}
              className="w-full sm:w-auto"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Go Back
            </Button>

            {user ? (
              <>
                <Button
                  variant="primary"
                  onClick={() => navigate('/dashboard')}
                  className="w-full sm:w-auto"
                >
                  <Home className="h-4 w-4" aria-hidden="true" />
                  Dashboard
                </Button>
                <Button
                  variant="outline"
                  onClick={() => navigate('/cards')}
                  className="w-full sm:w-auto"
                >
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  My Workout Cards
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="primary"
                  onClick={() => navigate('/')}
                  className="w-full sm:w-auto"
                >
                  <Home className="h-4 w-4" aria-hidden="true" />
                  Home
                </Button>
                <Button
                  variant="outline"
                  onClick={() => navigate('/login')}
                  className="w-full sm:w-auto"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Sign In
                </Button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
