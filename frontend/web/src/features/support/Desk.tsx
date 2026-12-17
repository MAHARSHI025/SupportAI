import type { ReactNode } from 'react';
import { Notifications } from '../automation/Notifications';
import { Workflow } from 'lucide-react';
const Automation = lazy(() => import('../automation/Automation'));
import { NavLink, Navigate, Route, Routes } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { TicketCheck, ContactRound, UsersRound, Settings2, MessagesSquare } from 'lucide-react';
import { lazy, Suspense } from 'react';
const Inbox = lazy(() => import('../chat/Inbox'));
import type { Workspace, Account, Catalog } from '@supportflow/contracts';
import { api } from '../../app/client';
import { DeskContext, State } from './shared';
import { Customers, CustomerProfile, CustomerForm } from './Customers';
import { Queue } from './Queue';
import { TicketProfile, TicketForm } from './Tickets';
import { Configuration } from './Configuration';
import './support.css';

export function Desk({
  workspace,
  user,
  children,
}: {
  workspace: Workspace;
  user: Account;
  children: ReactNode;
}) {
  const base = '/workspaces/' + workspace.id,
    root = '/w/' + workspace.id;
  const query = useQuery({
    queryKey: [base, '/support'],
    queryFn: () => api<Catalog>(base + '/support'),
  });
  if (!query.data) return <State error={query.error} retry={query.refetch} />;
  const config = query.data;
  const manage = config.permissions.includes('routing:manage');
  return (
    <DeskContext.Provider value={{ ...config, base, root, me: user.id }}>
      <div className="sd-shell">
        <aside className="sd-nav">
          <div className="sd-business">
            <b>{config.settings.name.slice(0, 1).toUpperCase()}</b>
            <div>
              <strong>{config.settings.name}</strong>
              <small>{workspace.role}</small>
            </div>
          </div>
          <nav aria-label="Workspace">
            <NavLink to={root + '/inbox'}>
              <MessagesSquare />
              Inbox
            </NavLink>
            <NavLink to={root + '/tickets'}>
              <TicketCheck />
              Tickets
            </NavLink>
            <NavLink to={root + '/customers'}>
              <ContactRound />
              Customers
            </NavLink>
            <NavLink to={root + '/team'}>
              <UsersRound />
              Team
            </NavLink>
            {manage && (
              <NavLink to={root + '/settings'}>
                <Settings2 />
                Settings
              </NavLink>
            )}
            {config.permissions.includes('settings:manage') && (
              <NavLink to={root + '/automation'}>
                <Workflow />
                Automation
              </NavLink>
            )}
          </nav>
        </aside>
        <div className="sd-page">
          <Notifications />
          {query.error && <State error={query.error} retry={query.refetch} />}
          <Routes>
            {config.permissions.includes('settings:manage') && (
              <Route
                path="automation"
                element={
                  <Suspense fallback={<p>Loading…</p>}>
                    <Automation />
                  </Suspense>
                }
              />
            )}
            <Route
              path="inbox"
              element={
                <Suspense fallback={<p>Opening inbox…</p>}>
                  <Inbox />
                </Suspense>
              }
            />
            <Route path="tickets" element={<Queue />} />
            <Route path="tickets/new" element={<TicketForm />} />
            <Route path="tickets/:ticket" element={<TicketProfile />} />
            <Route path="customers" element={<Customers />} />
            <Route path="customers/new" element={<CustomerForm />} />
            <Route path="customers/:customer" element={<CustomerProfile />} />
            <Route path="team" element={children} />
            {manage && <Route path="settings" element={<Configuration />} />}
            <Route path="*" element={<Navigate to={root + '/tickets'} replace />} />
          </Routes>
        </div>
      </div>
    </DeskContext.Provider>
  );
}
