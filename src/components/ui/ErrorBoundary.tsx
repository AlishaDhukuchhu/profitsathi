import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from './Primitives';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error) {
    console.error('ProfitSathi ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-[#DC2626]">
            <AlertCircle className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-semibold text-[#182230] dark:text-white">
            Something went wrong on this screen
          </h2>
          <p className="mt-1 max-w-md text-sm text-[#667085] dark:text-slate-400">
            {this.state.errorMessage}
          </p>
          <div className="mt-5 flex gap-2">
            <Button
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
            >
              Try Again
            </Button>
            <Button variant="outline" onClick={() => window.location.reload()}>
              Reload App
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
