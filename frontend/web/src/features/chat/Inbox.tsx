import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Inbox as InboxIcon, SlidersHorizontal } from 'lucide-react';
import type { Conversation, Page, Ticket } from '@supportflow/contracts';
import { Confirmation, notify } from '../../app/Feedback';
import { chatAccess } from '../../app/client';
import { useDesk, SearchBox, Pager, split, useRead } from '../support/shared';
import { Thread } from './Thread';
import { type Connection, useLive, send } from './live';

export default function Inbox() {
  const { root } = useDesk();
  const auth = useCallback(
    async () => ({ business: root.split('/')[2], token: await chatAccess() }),
    [root],
  );
  const { live, error, retry } = useLive(root, auth);
  return (
    <>
      <div className="sd-head">
        <h1>Inbox</h1>
        <Link to={root + '/tickets'}>View tickets</Link>
      </div>
      {error && (
        <p role="alert">
          {error} <button onClick={retry}>Retry</button>
        </p>
      )}
      {live ? <Mailbox conn={live} /> : !error && <p role="status">Connecting…</p>}
    </>
  );
}
function Mailbox({ conn }: { conn: Connection }) {
  const [page, change] = useState(1);
  const [filter, show] = useState('open');
  const [search, find] = useState('');
  const [selected, choose] = useState('');
  const { settings, agents } = useDesk();
  const list = useQuery({
    queryKey: ['chat', conn.scope, 'list', filter, page, search],
    queryFn: () =>
      send<Page<Conversation>>(conn, 'list', {
        closed: filter === 'closed',
        mine: filter === 'mine',
        search,
        page: page - 1,
      }),
    refetchInterval: 30000,
  });
  const current = list.data?.items.find((i) => i.id === selected) ?? list.data?.items[0];
  useEffect(() => {
    if (current) choose(current.id);
  }, [current]);
  return (
    <div className="chat-inbox sd-panel">
      <section className="chat-list">
        <SearchBox
          value={search}
          search={(s) => {
            change(1);
            find(s);
          }}
          placeholder="Name, email or tag"
        />
        <div className="sd-tabs">
          {['open', 'mine', 'closed'].map((f) => (
            <button
              key={f}
              onClick={() => {
                show(f);
                change(1);
              }}
              aria-pressed={filter === f}
            >
              {f}
            </button>
          ))}
        </div>
        {list.error ? (
          <p role="alert">
            Could not load conversations. <button onClick={() => void list.refetch()}>Retry</button>
          </p>
        ) : !list.data ? (
          <p>Loading…</p>
        ) : (
          <>
            {!list.data.items.length && <p>No conversations here yet.</p>}
            {list.data.items.map((i) => (
              <button
                className="chat-item"
                aria-pressed={current?.id === i.id}
                key={i.id}
                onClick={() => choose(i.id)}
              >
                <strong>{i.name}</strong>
                {!!i.unread && <b>{i.unread}</b>}
                <span>{i.preview}</span>
                <small>
                  {agents.find((a) => a.id === i.agentId)?.name ?? 'Unassigned'} ·{' '}
                  {new Date(i.updated).toLocaleTimeString([], {
                    timeZone: settings.timezone,
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </small>
              </button>
            ))}
            <Pager page={page} more={list.data.more} change={change} />
          </>
        )}
      </section>
      {current ? (
        <section className="chat-view" key={current.id}>
          <Routing
            key={current.version}
            thread={current}
            conn={conn}
            reset={() => void list.refetch()}
          />
          <Thread conn={conn} id={current.id} staff timezone={settings.timezone} />
        </section>
      ) : (
        <div className="sd-empty">
          <InboxIcon />
          <h2>Customer conversations</h2>
          <p>Messages from the chat widget will arrive here.</p>
        </div>
      )}
    </div>
  );
}

function Routing({
  thread: t,
  conn,
  reset,
}: {
  thread: Conversation;
  conn: Connection;
  reset: () => void;
}) {
  const { agents, departments, root } = useDesk();
  const [open, toggle] = useState(false);
  const [dept, department] = useState(t.departmentId || '');
  const [agent, assign] = useState(t.agentId || '');
  const [tags, tag] = useState(t.tags.join(', '));
  const [ticket, link] = useState(t.ticketId || '');
  const [search, find] = useState('');
  const [busy, saving] = useState(false);
  const [error, fail] = useState('');
  const tickets = useRead<Page<Ticket>>('/tickets?q=' + encodeURIComponent(search), open);
  const roster = departments.find((d) => d.id === dept);
  const [confirmClose, ask] = useState(false);
  async function update(closed: boolean) {
    saving(true);
    try {
      await send(conn, 'manage', {
        id: t.id,
        agentId: agent || null,
        departmentId: dept || null,
        ticketId: ticket || null,
        tags: split(tags),
        closed,
        version: t.version,
      });
      notify(
        closed === t.closed
          ? 'Conversation updated'
          : closed
            ? 'Conversation closed'
            : 'Conversation reopened',
      );
      toggle(false);
      reset();
    } catch (e) {
      notify('Could not update the conversation', true);
      fail(e instanceof Error ? e.message : 'Could not save changes.');
      reset();
    } finally {
      saving(false);
    }
  }
  return (
    <div className="chat-routing">
      <Confirmation
        close={() => ask(false)}
        decision={
          confirmClose
            ? {
                title: 'Close conversation?',
                description:
                  'Save your changes and move this chat to closed conversations. You can reopen it later.',
                action: 'Close conversation',
                run: () => void update(true),
              }
            : null
        }
      />
      <div className="sd-chosen">
        <div>
          <strong>{t.name}</strong> {t.rating && '★ ' + t.rating}
          <small>{t.email ? t.email + ' · unverified' : 'Anonymous visitor'}</small>
        </div>
        {t.ticketId && <Link to={root + '/tickets/' + t.ticketId}>Linked ticket</Link>}
        <button className="sd-outline" onClick={() => toggle(!open)} aria-expanded={open}>
          <SlidersHorizontal size={15} />
          Manage
        </button>
      </div>
      {open && (
        <div className="chat-options">
          <label>
            Department
            <select
              value={dept}
              onChange={(e) => {
                department(e.target.value);
                assign('');
              }}
            >
              <option value="">None</option>
              {departments
                .filter((d) => d.active)
                .map((d) => (
                  <option value={d.id} key={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Agent
            <select value={agent} onChange={(e) => assign(e.target.value)}>
              <option value="">Unassigned</option>
              {agents
                .filter((a) => !roster || roster.members.includes(a.id))
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="wide">
            Tags
            <input
              value={tags}
              onChange={(e) => tag(e.target.value)}
              placeholder="Separate tags with commas"
            />
          </label>
          <div className="wide">
            <SearchBox value={search} search={find} placeholder="Find a ticket to link" />
            <select aria-label="Link ticket" value={ticket} onChange={(e) => link(e.target.value)}>
              <option value="">No ticket linked</option>
              {ticket && !tickets.data?.items.some((i) => i.id === ticket) && (
                <option value={ticket}>Selected ticket</option>
              )}
              {tickets.data?.items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.number} · {i.subject}
                </option>
              ))}
            </select>
          </div>
          <button className="sf-btn" disabled={busy} onClick={() => void update(t.closed)}>
            Save
          </button>
          <button disabled={busy} onClick={() => (t.closed ? void update(false) : ask(true))}>
            {t.closed ? 'Reopen' : 'Close conversation'}
          </button>
          {error && (
            <p className="wide" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
