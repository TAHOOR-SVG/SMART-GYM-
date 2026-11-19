import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected rendering error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--sg-bg-main)] text-[var(--sg-text-primary)] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[var(--sg-bg-card)] border border-[var(--sg-border)] p-6 text-center space-y-4">
            <div className="h-12 w-12 rounded-xl bg-red-950/60 border border-red-500/30 flex items-center justify-center mx-auto">
              <AlertTriangle className="h-6 w-6 text-red-400" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-semibold">SmartGym encountered a view error</h1>
            <p className="text-sm text-[var(--sg-text-secondary)]">{this.state.errorMessage}</p>
            <Button
              variant="primary"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.assign('/dashboard');
              }}
            >
              Return to Dashboard
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
