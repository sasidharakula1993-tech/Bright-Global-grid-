import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/theme.css';
import './styles/login.css';
import './employee/styles/employee.css';
import './teamLeader/styles/teamLeader.css';
import './manager/styles/manager.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
