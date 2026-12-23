import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error.',
    };
  }

  public componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[GYAN X AI ErrorBoundary]', error, info.componentStack);
  }

  private handleRecover = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  public render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-[100dvh] w-full items-center justify-center bg-[#03050C] p-6 text-slate-100">
        <div className="w-full max-w-md rounded-3xl border border-cyan-400/25 bg-[#090F24]/90 backdrop-blur-xl p-6 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400 border border-rose-500/30">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-white">Something hiccupped</h1>
            <p className="text-xs leading-relaxed text-slate-300">
              Your saved chats and memory are safe. Tap below to restore GYAN X AI smoothly.
            </p>
            {this.state.errorMessage && (
              <p className="mt-2 rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-[11px] font-mono text-rose-200 break-words">
                {this.state.errorMessage.slice(0, 160)}
              </p>
            )}
          </div>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleRecover}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 px-4 text-sm font-semibold text-white hover:opacity-90 active:scale-[0.98] transition-transform cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[44px] rounded-xl border border-white/15 bg-white/[0.06] px-4 text-sm font-medium text-slate-200 hover:bg-white/[0.12] active:scale-[0.98] transition-transform cursor-pointer"
            >
              Reload App
            </button>
          </div>
        </div>
      </div>
    );
  }
}
