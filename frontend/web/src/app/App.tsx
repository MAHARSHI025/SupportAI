import { lazy, Suspense, useState, useEffect } from 'react';
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router';
import type { Account, SignIn } from '@supportflow/contracts';
import { remember, restore } from './client';
import { Landing } from '../features/access/Landing';
import { Skeleton } from './Skeleton';
import { Auth, type Mode } from '../features/access/Auth';
const Status = lazy(() =>
  import('../features/status/StatusPage').then((m) => ({ default: m.StatusPage })),
);
const Workspace = lazy(() =>
  import('../features/access/Workspace').then((m) => ({ default: m.WorkspacePage })),
);
const modes: Mode[] = ['login', 'signup', 'forgot-password', 'reset-password', 'verify'];
const pages = {
  list: '/workspaces',
  create: '/onboarding',
  team: '/w/:id/*',
  profile: '/profile',
} as const;
export function App() {
  const [account, set] = useState<Account | null>();
  const nav = useNavigate();
  useEffect(() => {
    restore().then(
      (result) => set(result.user),
      () => set(null),
    );
  }, []);
  function signed(result: SignIn) {
    remember(result);
    set(result.user);
  }
  function logout() {
    remember();
    set(null);
    nav('/login', { replace: true });
  }
  const loading = <main className="sf-loading"><Skeleton variant="page" label="Opening SupportFlow" /></main>;
  return (
    <Suspense fallback={loading}>
      <Routes>
        <Route path="/" element={<Landing signed={!!account} />} />
        <Route path="/status" element={<Status />} />
        <Route path="/register" element={<Navigate to="/signup" replace />} />
        {modes.map((mode) => (
          <Route
            key={mode}
            path={'/' + mode}
            element={
              account && mode !== 'reset-password' ? (
                <Navigate replace to="/workspaces" />
              ) : (
                <Auth
                  key={mode}
                  mode={mode}
                  onSignIn={signed}
                  onReset={() => {
                    remember();
                    set(null);
                  }}
                />
              )
            }
          />
        ))}
        {(Object.keys(pages) as (keyof typeof pages)[]).map((view) => (
          <Route
            key={view}
            path={pages[view]}
            element={
              account === undefined ? (
                loading
              ) : account ? (
                <Workspace key={view} view={view} user={account} logout={logout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
        ))}
        <Route
          path="*"
          element={
            <main className="sf-loading">
              <h1>Page not found</h1>
              <Link to="/">Return home</Link>
            </main>
          }
        />
      </Routes>
    </Suspense>
  );
}
