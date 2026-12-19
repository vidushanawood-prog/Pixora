import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{children: React.ReactNode}, State> {
  state: State = {hasError: false, message: ''};

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('PIXORA ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8F9FC] dark:bg-[#0A0A0F] text-[#111318] dark:text-[#F4F5F8] p-6">
          <div className="max-w-md w-full rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#13131B] p-8 text-center">
            <h1 className="font-display text-2xl font-semibold">Something went wrong</h1>
            <p className="mt-3 text-sm text-[#5A6072] dark:text-[#9CA3B8]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-5 py-2.5 rounded-lg bg-[#7C5CFF] text-white text-sm font-medium hover:bg-[#6D4DF2] transition-colors"
            >
              Reload PIXORA
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
