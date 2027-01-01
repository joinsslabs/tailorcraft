// First, so a job sent by the bookmark is read before signing in changes the address.
import './lib/incoming';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { reportError } from './lib/api';
import { Root } from './Root';

window.addEventListener('error', (e) => e.error && reportError(e.error));
window.addEventListener('unhandledrejection', (e) => reportError(e.reason));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
