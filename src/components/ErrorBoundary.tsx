import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  sectionName?: string;
  onReturnHome?: () => void;
  returnHomeLabel?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Prevents localized React render exceptions from crashing the entire Bright Grid Global portal
 * while withholding internal stack traces or server details from the UI.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('[Bright Grid UI Boundary]', {
      section: this.props.sectionName ?? 'Workspace',
      name: error.name,
      message: error.message,
      componentStack: errorInfo.componentStack?.slice(0, 300),
    });
  }

  handleRetry = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <section
          className="bgg-card"
          role="alert"
          aria-live="assertive"
          style={{ maxWidth: 640, margin: '2rem auto' }}
        >
          <div className="bgg-card-header">
            <div className="bgg-inline-icon-text">
              <AlertTriangle size={18} className="bgg-text-primary" aria-hidden="true" />
              <h3>Unable to render {this.props.sectionName ?? 'this section'}</h3>
            </div>
            <span className="bgg-badge">Recovered Safely</span>
          </div>
          <p className="bgg-muted-text">
            An unexpected display error occurred. Your session and company data remain safe. Please
            retry loading this view or return to the main dashboard.
          </p>
          <div className="bgg-inline-actions" style={{ marginTop: 12 }}>
            <button type="button" className="bgg-btn-primary" onClick={this.handleRetry}>
              <RefreshCw size={14} aria-hidden="true" />
              <span>Retry View</span>
            </button>
            {this.props.onReturnHome && (
              <button type="button" className="bgg-btn-outline" onClick={this.props.onReturnHome}>
                <span>{this.props.returnHomeLabel ?? 'Return to Dashboard'}</span>
              </button>
            )}
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
