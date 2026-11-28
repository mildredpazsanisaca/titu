import { Component, type ErrorInfo, type ReactNode } from 'react';
import './pages.css';

interface Props { children: ReactNode }
interface State { failed: boolean }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="page-state" role="alert">
        <h1>Algo salió mal</h1>
        <p>Ocurrió un error inesperado.</p>
        <div className="page-state-actions">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Recargar
          </button>
          <a className="btn" href="#/" onClick={() => this.setState({ failed: false })}>
            Ir a mis tableros
          </a>
        </div>
      </div>
    );
  }
}
