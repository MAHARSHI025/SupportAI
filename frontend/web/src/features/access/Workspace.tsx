import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  ChevronDown,
  LogOut,
  Monitor,
  Plus,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import type { Account, Workspace, Device, Team, Role } from '@supportflow/contracts';
import { api, cache, explain } from '../../app/client';
import { Confirmation, notify, type Decision } from '../../app/Feedback';
import { Logo } from './Landing';
import { Desk } from '../support/Desk';
type Directory = { workspaces: Workspace[]; invitations: Workspace[] };
const zones = ['UTC', ...Intl.supportedValuesOf('timeZone')];
const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
const roles: Role[] = ['admin', 'manager', 'agent'];
export function WorkspacePage({
  user,
  logout,
  view,
}: {
  user: Account;
  logout: () => void;
  view: 'list' | 'create' | 'team' | 'profile';
}) {
  const nav = useNavigate();
  const [decision, ask] = useState<Decision | null>(null);
  const { id } = useParams();
  const [name, setName] = useState('');
  const [timezone, setZone] = useState(local);
  const directory = useQuery({
    queryKey: ['directory', user.id],
    queryFn: () => api<Directory>('/workspaces'),
    staleTime: 0,
  });
  const selected = directory.data?.workspaces.find((w) => w.id === id);
  const action = useMutation({
    mutationFn: async (invite?: string) => {
      const result = await api<{ id: string }>(
        invite ? '/workspaces/' + invite + '/accept' : '/workspaces',
        invite ? {} : { name: name.trim(), timezone },
      );
      await directory.refetch();
      return result.id;
    },
    onSuccess: (target, invite) => {
      notify(invite ? 'Workspace joined' : 'Workspace created');
      nav('/w/' + target);
    },
  });
  const exit = useMutation({
    mutationFn: (all: boolean) => api('/auth/' + (all ? 'logout-all' : 'logout'), {}),
    onSuccess: () => {
      notify('Signed out');
      logout();
    },
  });
  const create =
    view === 'create' ||
    (view === 'list' &&
      directory.data &&
      !directory.data.workspaces.length &&
      !directory.data.invitations.length);
  return (
    <div className="sf-app">
      <Confirmation decision={decision} close={() => ask(null)} />
      <div className="sf-bar">
        <div className="sf-width">
          <Logo />
          <div className="sf-actions">
            <Link to="/workspaces" className="sf-inline">
              <Building2 size={16} />
              Workspaces
            </Link>
            <Link
              className="sf-avatar"
              title={user.email}
              to="/profile"
              aria-label="Account and sessions"
            >
              {user.name[0]?.toUpperCase()}
            </Link>
            <button
              title="Log out"
              aria-label="Log out"
              disabled={exit.isPending}
              onClick={() =>
                ask({
                  title: 'Log out?',
                  description: 'You’ll need to sign in again on this device.',
                  action: 'Log out',
                  run: () => exit.mutate(false),
                })
              }
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </div>
      <main className={selected ? 'sf-desk sf-support' : 'sf-desk'}>
        {exit.error && <p role="alert">{explain(exit.error)}</p>}
        {directory.isPending ? (
          <p role="status">Loading workspaces…</p>
        ) : directory.error ? (
          <p role="alert">
            {explain(directory.error)}{' '}
            <button onClick={() => void directory.refetch()}>Retry</button>
          </p>
        ) : view === 'profile' ? (
          <Profile ask={ask} user={user} logout={() => exit.mutate(true)} />
        ) : create ? (
          <div className="sf-card sf-start">
            <Building2 />
            <h1>Create a workspace</h1>
            <p>Welcome, {user.name}. Set up a private space for your team.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                action.mutate(undefined);
              }}
            >
              <label>
                Business name
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Acme Studio"
                />
              </label>
              <label>
                Time zone
                <select value={timezone} onChange={(e) => setZone(e.target.value)}>
                  {Array.from(new Set([local, ...zones])).map((z) => (
                    <option key={z}>{z}</option>
                  ))}
                </select>
              </label>
              <button className="sf-btn" disabled={action.isPending || name.trim().length < 2}>
                Create workspace <ArrowRight size={17} />
              </button>
              {view === 'create' && <Link to="/workspaces">Cancel</Link>}
            </form>
          </div>
        ) : view === 'team' ? (
          selected ? (
            <Desk key={selected.id} workspace={selected} user={user}>
              <TeamPage ask={ask} workspace={selected} />
            </Desk>
          ) : (
            <p>
              Workspace unavailable. <Link to="/workspaces">Return to workspaces</Link>
            </p>
          )
        ) : (
          <>
            <h1>Your workspaces</h1>
            <p>Signed in as {user.email}</p>
            {directory.data.invitations.map((w) => (
              <div className="sf-card sf-row" key={w.id}>
                <Building2 size={24} />
                <div>
                  <strong>{w.name}</strong>
                  <p>Invited as {w.role}</p>
                </div>
                <button
                  className="sf-btn"
                  disabled={action.isPending}
                  onClick={() => action.mutate(w.id)}
                >
                  Join workspace
                </button>
              </div>
            ))}
            {directory.data.workspaces.map((w) => (
              <Link className="sf-card sf-row" key={w.id} to={'/w/' + w.id}>
                <Building2 size={24} />
                <div>
                  <strong>{w.name}</strong>
                  <p>
                    {w.role} · {w.timezone}
                  </p>
                </div>
                <ArrowRight size={19} />
              </Link>
            ))}
            <Link className="sf-btn" to="/onboarding">
              <Plus size={18} />
              New workspace
            </Link>
          </>
        )}
        {action.error && <p role="alert">{explain(action.error)}</p>}
      </main>
    </div>
  );
}

function TeamPage({ workspace: w, ask }: { workspace: Workspace; ask: (d: Decision) => void }) {
  const base = '/workspaces/' + w.id;
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('agent');

  const team = useQuery({ queryKey: ['team', w.id], queryFn: () => api<Team>(base + '/team') });
  const update = useMutation({
    mutationFn: ({ id, role }: { id?: string; role: Role }) =>
      id
        ? api(base + '/members/' + id, { role }, 'PATCH')
        : api(base + '/invitations', { role, email: email.trim() }),

    onSuccess: (_, v) => {
      notify(v.id ? 'Role updated.' : 'Invitation sent to ' + email + '.');
      if (!v.id) setEmail('');
    },
    onSettled: () => cache.invalidateQueries({ queryKey: ['team', w.id] }),
  });
  const manage = team.data?.permissions.includes('role:manage');
  return (
    <>
      <Link className="sf-inline" to="/workspaces">
        Switch workspace <ChevronDown size={15} />
      </Link>
      <h1>{w.name}</h1>
      <p>
        {w.timezone} · Your role is {w.role}
      </p>
      {team.isPending ? (
        <p role="status">Loading team…</p>
      ) : team.error ? (
        <p role="alert">
          {explain(team.error)} <button onClick={() => void team.refetch()}>Retry</button>
        </p>
      ) : (
        <>
          {team.data.permissions.includes('agent:manage') && (
            <section className="sf-card">
              <h2>
                <UserPlus size={19} />
                Invite a teammate
              </h2>
              <form
                className="sf-invite"
                onSubmit={(e) => {
                  e.preventDefault();
                  update.mutate({ role });
                }}
              >
                <label>
                  Work email
                  <input
                    type="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="teammate@company.com"
                  />
                </label>
                <label>
                  Role
                  <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
                    {roles
                      .filter((r) => manage || r !== 'admin')
                      .map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                  </select>
                </label>
                <button className="sf-btn" disabled={update.isPending}>
                  Send invitation
                </button>
              </form>
            </section>
          )}

          {update.error && <p role="alert">{explain(update.error)}</p>}
          <section className="sf-card">
            <h2>
              <UsersRound size={19} />
              Team members · {team.data.members.length}
            </h2>
            {team.data.members.map((m) => (
              <div key={m.id} className="sf-line">
                <div>
                  <strong>{m.name}</strong>
                  <p>{m.email}</p>
                </div>
                {manage && m.role !== 'owner' ? (
                  <select
                    aria-label={'Role for ' + m.name}
                    value={m.role}
                    disabled={update.isPending}
                    onChange={(e) => {
                      const next = e.target.value as Role;
                      ask({
                        title: 'Change team role?',
                        description:
                          'Change ' +
                          m.name +
                          ' from ' +
                          m.role +
                          ' to ' +
                          next +
                          '? This changes their workspace permissions.',
                        action: 'Change role',
                        run: () => update.mutate({ id: m.id, role: next }),
                      });
                    }}
                  >
                    {roles.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                ) : (
                  <span>{m.role}</span>
                )}
              </div>
            ))}
            {team.data.pending.map((m) => (
              <div className="sf-line" key={m.email}>
                <div>
                  <strong>{m.email}</strong>
                  <p>Invitation pending</p>
                </div>
                <span>{m.role}</span>
              </div>
            ))}
          </section>
        </>
      )}
    </>
  );
}

function Profile({
  user,
  logout,
  ask,
}: {
  user: Account;
  logout: () => void;
  ask: (d: Decision) => void;
}) {
  const sessions = useQuery({
    queryKey: ['sessions', user.id],
    queryFn: () => api<Device[]>('/auth/sessions'),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => api('/auth/sessions/' + id, undefined, 'DELETE'),
    onSuccess: () => {
      notify('Device signed out');
      return sessions.refetch();
    },
  });
  return (
    <>
      <h1>{user.name}</h1>
      <p>{user.email}</p>
      <section className="sf-card">
        <h2>
          <Monitor size={20} />
          Signed-in devices
        </h2>
        {sessions.isPending && <p>Loading devices…</p>}
        {(sessions.error || revoke.error) && (
          <p role="alert">{explain(sessions.error || revoke.error)}</p>
        )}
        {sessions.data?.map((s) => (
          <div className="sf-line" key={s.id}>
            <div>
              <strong>
                {s.current ? 'This device' : 'Other device'} ·{' '}
                {new Date(s.createdAt).toLocaleString()}
              </strong>
              <p>{s.device}</p>
            </div>
            {!s.current && (
              <button
                disabled={revoke.isPending}
                onClick={() =>
                  ask({
                    title: 'Revoke access?',
                    description: 'This will sign out ' + s.device + '.',
                    action: 'Revoke access',
                    run: () => revoke.mutate(s.id),
                  })
                }
              >
                Revoke
              </button>
            )}
          </div>
        ))}
      </section>
      <button
        className="sf-btn"
        onClick={() =>
          ask({
            title: 'Log out everywhere?',
            description: 'This ends every active session, including this one.',
            action: 'Log out everywhere',
            run: logout,
          })
        }
      >
        Log out everywhere
      </button>
    </>
  );
}
import { Skeleton } from '../../app/Skeleton';
