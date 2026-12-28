import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App.tsx';
import { installAuthFetch } from './utils/authFetch';
import { purgeLegacyCredentials } from './utils/authService';
import { initPWAInstallListener } from './hooks/usePWAInstall';

purgeLegacyCredentials();
installAuthFetch();
initPWAInstallListener();
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
