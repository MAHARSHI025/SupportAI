import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import type { Updates, Deadline, Ticket } from '@supportflow/contracts';
import { api, cache } from '../../app/client';
import { DateStamp, State, useDesk } from '../support/shared';
import './automation.css';

export function Notifications() {
  const { base, root } = useDesk();
  const [open, toggle] = useState(false);
  const feed = useQuery({
    queryKey: ['notifications', base],
    queryFn: () => api<Updates>(base + '/notifications/sync', {}),
    refetchInterval: 15000,
  });
  const change = useMutation({
    mutationFn: (d: { notice?: string } | { inApp: boolean; email: boolean }) =>
      'inApp' in d
        ? api(base + '/notifications/preferences', d, 'PUT')
        : api(base + '/notifications/read', d),
    onSuccess: () => feed.refetch(),
  });
  const data = feed.data;
  return (
    <div className="au-notices">
      <button className="au-bell" onClick={() => toggle(!open)} aria-expanded={open}>
        <Bell size={17} />
        Notifications {!!data?.unread && <b>{data.unread}</b>}
      </button>
      {open && (
        <section className="sd-panel au-menu">
          {!data || feed.error ? (
            <State error={feed.error} retry={feed.refetch} />
          ) : (
            <>
              <div className="sd-chosen">
                <strong>Notifications</strong>
                <button
                  disabled={!data.unread || change.isPending}
                  onClick={() => change.mutate({})}
                >
                  <CheckCheck size={15} /> Mark all read
                </button>
              </div>
              <div className="sd-tools">
                <label className="sd-check">
                  <input
                    type="checkbox"
                    checked={!!data.inApp}
                    disabled={change.isPending}
                    onChange={(e) => change.mutate({ inApp: e.target.checked, email: data.email })}
                  />
                  In app
                </label>
                <label className="sd-check">
                  <input
                    type="checkbox"
                    checked={!!data.email}
                    disabled={change.isPending}
                    onChange={(e) => change.mutate({ inApp: data.inApp, email: e.target.checked })}
                  />
                  Email me
                </label>
              </div>
              {change.error && <p role="alert">Could not save changes.</p>}
              {!data.items.length && <p>No updates yet.</p>}
              {data.items.map((n) => (
                <Link
                  className={'au-update ' + (n.read ? '' : 'new')}
                  to={root + (n.ticketId ? '/tickets/' + n.ticketId : '/inbox')}
                  key={n.id}
                  onClick={() => {
                    if (!n.read) change.mutate({ notice: n.id });
                    toggle(false);
                  }}
                >
                  {n.message}
                  <small>
                    <DateStamp value={n.createdAt} />
                    {n.delivery !== 'none' && ' · Email ' + n.delivery}
                  </small>
                </Link>
              ))}
            </>
          )}
          <button className="sd-outline" onClick={() => toggle(false)}>
            Close
          </button>
        </section>
      )}
    </div>
  );
}
function countdown(due: string | null, finished: string | null, paused: string | null) {
  if (!due) return 'No deadline';
  const diff =
    Date.parse(due) - (finished ? Date.parse(finished) : paused ? Date.parse(paused) : Date.now());
  if (finished) return diff >= 0 ? 'Met' : 'Late';
  if (paused && diff > 0) return 'Paused';
  const mins = Math.ceil(Math.abs(diff) / 60000);
  return (
    (mins >= 60 ? Math.floor(mins / 60) + 'h ' : '') +
    (mins % 60) +
    'm ' +
    (diff > 0 ? 'left' : 'overdue')
  );
}
export function ServiceClock({ ticket: t }: { ticket: Ticket }) {
  const { base } = useDesk();
  const path = '/tickets/' + t.id;
  const { data, error, refetch } = useQuery({
    queryKey: [base, path + '/sla'],
    queryFn: () => api<(Deadline & { ticketVersion: number }) | null>(base + path + '/sla'),
    refetchInterval: 15000,
  });
  const mark = useMutation({
    mutationFn: () => api(base + path + '/responded', {}),
    onSuccess: () => refetch(),
  });
  if (error) return <State error={error} retry={refetch} />;
  if (!data?.cycle) return null;
  const outdated = t.version !== data.ticketVersion;
  return (
    <>
      {outdated && (
        <div className="au-stale" role="status">
          This ticket changed.{' '}
          <button onClick={() => void cache.invalidateQueries({ queryKey: [base, path] })}>
            Load latest and discard edits
          </button>
        </div>
      )}
      {(data.responseDue || data.resolutionDue) && (
        <section className="au-clock">
          <h2>Service targets</h2>
          {(
            [
              ['First response', data.responseDue, data.firstAt ?? data.resolvedAt],
              ['Resolution', data.resolutionDue, data.resolvedAt],
            ] as const
          ).map(([name, due, at]) => (
            <div key={name}>
              <strong>{name}</strong>
              <span>{countdown(due, at, data.pausedAt)}</span>
              <small>{data.pausedAt ? 'Waiting for customer' : <DateStamp value={due} />}</small>
            </div>
          ))}
          {!data.firstAt && !data.resolvedAt && (
            <>
              <button
                className="sd-outline"
                disabled={mark.isPending}
                onClick={() => mark.mutate()}
              >
                Record first response
              </button>
              <small>Use after replying outside chat. This button only records the time.</small>
            </>
          )}
          {mark.error && <p role="alert">Refresh to check the response time.</p>}
        </section>
      )}
    </>
  );
}
