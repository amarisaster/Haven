import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './haven-classic.css';
import App from './App';
import { initNotifications } from './lib/notifications';
import { syncFromNativeStorage } from './lib/storage';
import { installHavenClassicCssVariables } from './design-system/emit-css-vars';

installHavenClassicCssVariables(document.documentElement.style);

syncFromNativeStorage().then(() => {
  initNotifications();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
