// ============================================
// JPID PUBLIC SCHOOL — Main Entry Point
// ============================================

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Styles (order matters)
import './styles/index.css';
import './styles/typography.css';
import './styles/animations.css';

// i18n initialization
import './i18n';

// App
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
