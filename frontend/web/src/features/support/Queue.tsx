import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Plus, Inbox, RefreshCw, SlidersHorizontal } from 'lucide-react';
import {
  priorities,
  statuses,
  type Ticket,
  type Customer,
  type Page,
} from '@supportflow/contracts';
import { notify } from '../../app/Feedback';
import { DateStamp, Pager, Options, SearchBox, State, label, useDesk, useRead } from './shared';

export function Queue({ customer }: { customer?: Customer }) {
  const { root, agents, me, departments, categories } = useDesk();
  const [params, setParams] = useSearchParams();
  const [history, setHistory] = useState(new URLSearchParams());
  const query = customer ? history : params;
  const [filters, show] = useState(query.has('departmentId') || query.has('categoryId'));
  const page = Number(query.get('page') || 1);
  const update = (patch: Record<string, string>, reset = false) => {
    const next = new URLSearchParams(reset ? '' : query);
    next.delete('page');
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (customer) setHistory(next);
    else setParams(next);
  };
  const path = new URLSearchParams(query);
  if (customer) path.set('customerId', customer.id);
  const list = useRead<Page<Ticket>>('/tickets?' + path);
  const agent = query.has('unassigned') ? 'none' : query.get('agentId') || '';
  return (
    <>
      <div className="sd-head">
        {customer ? (
          <h2>Ticket history</h2>
        ) : (
          <div>
            <h1>Tickets</h1>
            <p>Track requests, priorities and assignments.</p>
          </div>
        )}
        <div className="sd-actions">
          <button
            aria-label="Refresh tickets"
            title="Refresh tickets"
            disabled={list.isFetching}
            onClick={() =>
              void list
                .refetch()
                .then((result) =>
                  notify(
                    result.isError ? 'Could not refresh tickets' : 'Tickets refreshed',
                    result.isError,
                  ),
                )
            }
          >
            <RefreshCw size={17} />
          </button>
          {customer?.active !== false && (
            <Link
              className="sf-btn"
              to={root + '/tickets/new' + (customer ? '?customer=' + customer.id : '')}
            >
              <Plus size={17} />
              New ticket
            </Link>
          )}
        </div>
      </div>
      {!customer && (
        <>
          <div className="sd-tools sd-filters">
            <SearchBox
              key={query.get('q')}
              value={query.get('q') || ''}
              search={(q) => update({ q })}
              placeholder="Search tickets or customers"
            />
            <select
              aria-label="Status"
              value={query.get('status') || ''}
              onChange={(e) => update({ status: e.target.value })}
            >
              <option value="">All statuses</option>
              <Options values={statuses} />
            </select>
            <select
              aria-label="Priority"
              value={query.get('priority') || ''}
              onChange={(e) => update({ priority: e.target.value })}
            >
              <option value="">All priorities</option>
              <Options values={priorities} />
            </select>
            <select
              aria-label="Assignee"
              value={agent}
              onChange={(e) => {
                const a = e.target.value;
                update({ agentId: a === 'none' ? '' : a, unassigned: a === 'none' ? 'yes' : '' });
              }}
            >
              <option value="">All agents</option>
              <option value={me}>Assigned to me</option>
              <option value="none">Unassigned</option>
              {agents
                .filter((a) => a.id !== me)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
            <button className="sd-outline" aria-expanded={filters} onClick={() => show(!filters)}>
              <SlidersHorizontal size={16} />
              Filters
            </button>
            {query.size > 0 && <button onClick={() => update({}, true)}>Clear</button>}
          </div>
          {filters && (
            <div className="sd-tools sd-filters">
              {(
                [
                  ['departmentId', 'departments', departments],
                  ['categoryId', 'categories', categories],
                ] as const
              ).map(([key, title, items]) => (
                <select
                  key={key}
                  aria-label={title}
                  value={query.get(key) || ''}
                  onChange={(e) => update({ [key]: e.target.value })}
                >
                  <option value="">All {title}</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
              ))}
            </div>
          )}
        </>
      )}
      {!list.data || list.error ? (
        <State error={list.error} retry={list.refetch} />
      ) : (
        <>
          <div className="sd-panel">
            {list.data.items.length ? (
              <>
                <div className="sd-ticket sd-columns">
                  <span>Ticket</span>
                  <span>Status</span>
                  <span>Priority</span>
                  <span>Assignee</span>
                  <span>Updated</span>
                </div>
                {list.data.items.map((t) => (
                  <Link className="sd-ticket" to={root + '/tickets/' + t.id} key={t.id}>
                    <div>
                      <strong>{t.subject}</strong>
                      <p>
                        {t.number} · {t.customerName}
                      </p>
                    </div>
                    <span className={'sd-badge ' + t.status}>{label(t.status)}</span>
                    <span className={'sd-priority ' + t.priority}>{label(t.priority)}</span>
                    <span>{agents.find((a) => a.id === t.agentId)?.name ?? 'Unassigned'}</span>
                    <DateStamp value={t.updatedAt} />
                  </Link>
                ))}
              </>
            ) : (
              <div className="sd-empty">
                <Inbox />
                <h2>{query.size ? 'No matching tickets' : 'No tickets yet'}</h2>
                <p>
                  {query.size
                    ? 'Try changing your filters.'
                    : customer
                      ? 'Ticket history will appear here.'
                      : 'Choose New ticket to log your first customer request.'}
                </p>
              </div>
            )}
          </div>
          <Pager page={page} more={list.data.more} change={(n) => update({ page: String(n) })} />
        </>
      )}
    </>
  );
}
