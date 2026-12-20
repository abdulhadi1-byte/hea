import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Strictly zero Service Workers registered — Hea is 100% service-workerless!

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
