import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = 'Something went wrong while syncing data. Please reload and try again.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed.error?.toLowerCase().includes('quota')) {
        message = 'Daily cloud database quota reached. Quota resets at midnight Pacific time.';
      } else if (parsed.error) {
        message = parsed.error;
      }
    } catch {
      if (error.message) message = error.message;
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error): void {
    console.error('Application error caught by ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-light-surface text-light-on-surface flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-6 h-6 text-light-error shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-headline-md text-light-on-surface">
                  Unable to load data
                </h1>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {this.state.message}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Reload app</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
