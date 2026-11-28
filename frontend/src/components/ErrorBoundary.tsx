import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  label?: string;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('UI error caught by boundary:', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div role="alert" className="border border-red bg-red-bg p-3 m-3" style={{ borderRadius: 2 }}>
          <div className="text-[13px] font-semibold text-red">{this.props.label ?? 'Something went wrong in this view'}</div>
          <div className="mt-1 text-[12.5px]">{this.state.error.message}</div>
          <button type="button" className="btn btn-sm mt-2" onClick={() => this.setState({ error: null })}>
            TRY AGAIN
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
