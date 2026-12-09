import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { router } from './app/router';
import { ProgressProvider } from './features/progress/ProgressProvider';
import { applyTheme, readStoredTheme } from './features/progress/storage';
import './styles/theme.css';

// Apply a saved theme before first render so a light preference never flashes dark.
applyTheme(readStoredTheme());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ProgressProvider>
      <RouterProvider router={router} />
    </ProgressProvider>
  </StrictMode>,
);
