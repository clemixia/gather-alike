import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import '../styles/global.css';

if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    // Only the update button reloads the tab. Other tabs can continue using the app.
    onNeedReload: () => {},
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
