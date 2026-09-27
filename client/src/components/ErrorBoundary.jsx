import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('HIVE Runtime Error Boundary caught an error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--bg-canvas, #0a0a0a)',
            color: 'var(--text-primary, #ffffff)',
            padding: '24px',
            fontFamily: 'system-ui, -apple-system, sans-serif'
          }}
        >
          <div
            style={{
              maxWidth: '520px',
              width: '100%',
              background: 'var(--bg-surface, #121212)',
              border: '1px solid var(--border-medium, #27272a)',
              borderRadius: '8px',
              padding: '32px',
              boxShadow: '0 10px 25px rgba(0, 0, 0, 0.5)',
              textAlign: 'center'
            }}
          >
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#ef4444',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px',
                fontSize: '1.2rem',
                fontWeight: 'bold'
              }}
            >
              !
            </div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: '700', marginBottom: '8px' }}>
              Something went wrong
            </h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted, #a1a1aa)', marginBottom: '20px', lineHeight: '1.5' }}>
              HIVE encountered an unexpected render issue. Don't worry, your session data is safe.
            </p>
            {this.state.error && (
              <div
                style={{
                  background: 'var(--bg-surface-secondary, #18181b)',
                  border: '1px solid var(--border-subtle, #27272a)',
                  borderRadius: '6px',
                  padding: '12px',
                  fontSize: '0.75rem',
                  color: '#ef4444',
                  textAlign: 'left',
                  fontFamily: 'monospace',
                  overflowX: 'auto',
                  marginBottom: '20px',
                  maxHeight: '120px'
                }}
              >
                {this.state.error.toString()}
              </div>
            )}
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                onClick={this.handleReload}
                style={{
                  padding: '8px 16px',
                  background: 'var(--btn-primary-bg, #ffffff)',
                  color: 'var(--btn-primary-text, #000000)',
                  border: 'none',
                  borderRadius: '6px',
                  fontWeight: '600',
                  fontSize: '0.82rem',
                  cursor: 'pointer'
                }}
              >
                Reload Page
              </button>
              <button
                onClick={this.handleGoHome}
                style={{
                  padding: '8px 16px',
                  background: 'transparent',
                  color: 'var(--text-primary, #ffffff)',
                  border: '1px solid var(--border-medium, #27272a)',
                  borderRadius: '6px',
                  fontWeight: '500',
                  fontSize: '0.82rem',
                  cursor: 'pointer'
                }}
              >
                Go to Home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;

