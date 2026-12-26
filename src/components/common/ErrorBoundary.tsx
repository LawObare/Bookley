import { Component, type ErrorInfo, type ReactNode } from 'react';
import errorNotFoundSvg from '@/assets/illustrations/error-not-found.svg';
import { EmptyState } from './EmptyState';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Bookley ErrorBoundary caught an error:', error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false });
    window.location.hash = '';
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-[var(--canvas)] text-[var(--ink)]">
          <EmptyState
            illustration={errorNotFoundSvg}
            illustrationAlt="Missing page illustration"
            title="A missing page"
            description="Something went off track, but your library and notes are safe."
            actionLabel="Return to Shelf"
            onAction={this.handleReset}
          />
        </main>
      );
    }

    return this.props.children;
  }
}
