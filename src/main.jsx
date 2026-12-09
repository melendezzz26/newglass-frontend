import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { ErrorBoundary } from './shared/components/feedback'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary title="La aplicación no se pudo mostrar">
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
