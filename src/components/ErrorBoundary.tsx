import React, { Component, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('SENTRIX ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && parsed.error && parsed.operationType) {
          friendly = `Database access error during ${parsed.operationType} (${parsed.path ?? 'unknown path'}): ${parsed.error}`;
        }
      } catch {
        // non-JSON error
      }

      return (
        <div className="min-h-screen bg-[#F5F3EC] text-[#252821] flex items-center justify-center p-6">
          <div className="max-w-lg w-full editorial-card p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#A35241]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="font-serif-editorial text-xl font-semibold text-[#252821]">
                Application Recovery
              </h2>
            </div>
            <p className="text-sm font-support text-[#5E6157] leading-relaxed break-words">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#252821] text-[#FFFFFF] text-sm font-medium hover:bg-[#252821]/90 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
