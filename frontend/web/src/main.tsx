import '@fontsource-variable/inter';
import './style.css';
import './features/access/access.css';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router';
import { cache } from './app/client';
import { Toasts } from './app/Feedback';
import { App } from './app/App';
import { lazy, Suspense } from 'react';
const VisitorChat = lazy(() => import('./features/chat/VisitorChat'));

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={cache}>
    <Toasts />
    <BrowserRouter>
      {location.pathname.startsWith('/chat/') ? (
        <Suspense fallback={null}>
          <VisitorChat />
        </Suspense>
      ) : (
        <App />
      )}
    </BrowserRouter>
  </QueryClientProvider>,
);
