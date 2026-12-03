import React from 'react';
import { RotateCcw, ShieldAlert } from 'lucide-react';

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
    return {
      hasError: true,
      message: error?.message || 'Unexpected application error.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught error:', error, info);
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-[#0A0B0E] p-4 text-zinc-100">
        <div className="w-full max-w-md rounded-lg border border-red-400/25 bg-[#111318] p-6 space-y-4 shadow-2xl">
          <div className="flex items-center gap-2.5 text-red-300">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <h1 className="font-display text-base font-semibold">Something went wrong</h1>
          </div>
          <p className="rounded border border-white/10 bg-[#0A0B0E] p-3 font-mono text-xs text-zinc-300 break-words">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-md bg-teal-500 text-xs font-semibold text-[#0A0B0E] hover:bg-teal-400"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reload Chess Studio</span>
          </button>
        </div>
      </div>
    );
  }
}
