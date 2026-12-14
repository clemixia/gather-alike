import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { RELEASE_NOTES_PATH } from './paths';
import { initializeTheme } from '../lib/theme';
import '../styles/global.css';

initializeTheme();

if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onNeedReload: () => {
      const { pathname } = window.location;
      // Leave active calls, edits, and auth forms open while the worker updates.
      if (pathname === '/' || pathname === RELEASE_NOTES_PATH || pathname.startsWith(`${RELEASE_NOTES_PATH}/`)) {
        window.location.reload();
      }
    },
    onRegisteredSW: (_url, registration) => {
      if (!registration) return;
      const checkForUpdate = () => {
        if (!document.hidden && navigator.onLine) void registration.update().catch(() => {});
      };
      window.setInterval(checkForUpdate, 60_000);
      document.addEventListener('visibilitychange', checkForUpdate);
      window.addEventListener('online', checkForUpdate);
    },
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
