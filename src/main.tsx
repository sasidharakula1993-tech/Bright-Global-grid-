import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import './styles/theme.css';
import './styles/login.css';
import './employee/styles/employee.css';
import './teamLeader/styles/teamLeader.css';
import './manager/styles/manager.css';

if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const label = reason instanceof Error ? reason.message : String(reason ?? 'Unknown rejection');
    console.warn('[Bright Grid Global] Captured unhandled async error:', label.slice(0, 200));
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary sectionName="Bright Grid Global Portal">
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
