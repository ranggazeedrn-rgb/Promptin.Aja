import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AppTopline } from './AppTopline';
import { AppFooter } from './AppFooter';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: ''
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Terjadi kendala saat menampilkan halaman.'
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[Promptin.Aja UI Error]', error.message, info.componentStack);
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.hash = '#/';
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="app-main">
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="PROMPTIN.AJA" meta="TERJADI KENDALA" />
          <div className="state-panel state-panel--center">
            <span className="mono state-panel__eyebrow">TERJADI KENDALA</span>
            <h1 className="state-panel__title">
              Halaman ini belum bisa <em>ditampilkan.</em>
            </h1>
            <p className="state-panel__copy">{this.state.message}</p>
            <div className="state-panel__actions">
              <button className="btn btn--primary" type="button" onClick={this.handleReset}>
                Kembali ke beranda
              </button>
            </div>
          </div>
          <AppFooter />
        </div>
      </div>
    );
  }
}
