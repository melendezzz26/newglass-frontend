import { Component } from 'react';
import { FeedbackMessage } from './FeedbackMessage';
import '../ui.css';
import './feedback.css';

// F13: un error de renderizado deja un aviso con salida en lugar de una pantalla en blanco.
// resetKey: al cambiar (por ejemplo, al navegar a otra vista) el boundary se reinicia solo.
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, resetKey: props.resetKey };
    this.retry = this.retry.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.resetKey) return { error: null, resetKey: props.resetKey };
    return null;
  }

  componentDidCatch(error, info) {
    // Se registra para soporte; a la persona usuaria nunca se le muestra el detalle técnico.
    console.error('Error de interfaz capturado', error, info?.componentStack);
    this.props.onError?.(error);
  }

  retry() {
    this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    const { title = 'Esta sección no se pudo mostrar', onHome } = this.props;
    return (
      <div className="ng-ui ng-error-boundary">
        <FeedbackMessage variant="error" title={title}>
          <p>Ocurrió un error inesperado en la pantalla. Tus datos guardados no se perdieron.
            Puedes reintentar o volver al inicio; si se repite, recarga la página.</p>
        </FeedbackMessage>
        <div className="ng-error-boundary__actions">
          <button type="button" className="ng-button ng-button--primary" onClick={this.retry}>Reintentar</button>
          {onHome && <button type="button" className="ng-button" onClick={() => { this.retry(); onHome(); }}>Volver al inicio</button>}
          <button type="button" className="ng-button" onClick={() => window.location.reload()}>Recargar página</button>
        </div>
      </div>
    );
  }
}
