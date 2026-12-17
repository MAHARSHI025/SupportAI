import { ServiceClock } from '../automation/Notifications';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  priorities,
  sources,
  transitions,
  type Activity,
  type Customer,
  type Page,
  type Ticket,
  type Status,
} from '@supportflow/contracts';
import {
  Back,
  Custom,
  DateStamp,
  Options,
  Pager,
  SearchBox,
  State,
  Submit,
  customData,
  label,
  useDesk,
  useRead,
  useSave,
  value,
} from './shared';

function CustomerPicker({ select }: { select: (id: string) => void }) {
  const { root } = useDesk();
  const [q, search] = useState('');
  const [page, change] = useState(1);
  const list = useRead<Page<Customer>>(
    '/customers?state=active&page=' + page + '&q=' + encodeURIComponent(q),
  );
  return (
    <div className="sd-panel sd-pick">
      <h2>Choose a customer</h2>
      <div className="sd-tools">
        <SearchBox
          value={q}
          search={(v) => {
            search(v);
            change(1);
          }}
          placeholder="Search name, email or phone"
        />
        <Link className="sd-outline" to={root + '/customers/new?next=ticket'}>
          Add customer
        </Link>
      </div>
      {!list.data || list.error ? (
        <State error={list.error} retry={list.refetch} />
      ) : (
        <>
          {!list.data.items.length && <p>No active customers found. Add a customer to continue.</p>}
          {list.data.items.map((c) => (
            <button key={c.id} onClick={() => select(c.id)}>
              <strong>{c.name}</strong> {c.email}
            </button>
          ))}
          <Pager page={page} more={list.data.more} change={change} />
        </>
      )}
    </div>
  );
}
export function TicketProfile() {
  const { ticket } = useParams();
  const query = useRead<Ticket>('/tickets/' + ticket);
  if (!query.data || query.error) return <State error={query.error} retry={query.refetch} />;
  return <TicketForm key={query.data.id + query.data.version} ticket={query.data} />;
}
export function TicketForm({ ticket: t }: { ticket?: Ticket }) {
  const { root, agents, departments, categories, fields } = useDesk();
  const [params, set] = useSearchParams();
  const customerId = t?.customerId ?? params.get('customer');
  const customer = useRead<Customer>('/customers/' + customerId, !!customerId && !t);
  const nav = useNavigate();
  const [agent, setAgent] = useState(t?.agentId ?? '');
  const [dept, setDept] = useState(t?.departmentId ?? '');
  const [status, setStatus] = useState<Status>(t?.status ?? 'open');
  const roster = departments.find((d) => d.id === dept);
  const save = useSave('/tickets' + (t ? '/' + t.id : ''), t ? 'PUT' : 'POST', (row) => {
    if (!t) nav(root + '/tickets/' + row.id, { replace: true });
  });
  function assign(v: string) {
    setAgent(v);
    if (status === 'assigned' || status === 'open')
      setStatus(v ? 'assigned' : t?.status === 'reopened' ? 'reopened' : 'open');
  }
  const active = !!t || customer.data?.active;
  return (
    <>
      <Back to={root + '/tickets'}>Tickets</Back>
      <div className="sd-head">
        <h1>{t ? t.number : 'New ticket'}</h1>
        {t && <span className={'sd-badge ' + t.status}>{label(t.status)}</span>}
      </div>
      {!customerId ? (
        <CustomerPicker select={(id) => set({ customer: id })} />
      ) : !active ? (
        <div>
          {customer.data ? (
            <p>Archived customers cannot open new tickets.</p>
          ) : (
            <State error={customer.error} retry={customer.refetch} />
          )}
          <button onClick={() => set({})}>Choose another customer</button>
        </div>
      ) : (
        <div className={t ? 'sd-detail' : ''}>
          <form
            className="sd-form sd-panel"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              save.mutate({
                version: t?.version ?? 0,
                customerId,
                subject: value(f, 'subject'),
                description: value(f, 'description'),
                agentId: agent || null,
                departmentId: dept || null,
                categoryId: value(f, 'category') || null,
                source: t?.source ?? value(f, 'source'),
                status,
                priority: value(f, 'priority'),
                note: value(f, 'note'),
                ...customData(f, fields),
              });
            }}
          >
            <div className="wide sd-chosen">
              <div>
                <small>Customer</small>
                <Link to={root + '/customers/' + customerId}>
                  {t?.customerName ?? customer.data?.name}
                </Link>
              </div>
              {t ? (
                <div>
                  <small>Created via {label(t.source)}</small>
                  <DateStamp value={t.createdAt} />
                </div>
              ) : (
                <button type="button" onClick={() => set({})}>
                  Change
                </button>
              )}
            </div>
            <label className="wide">
              Subject
              <input name="subject" required maxLength={200} defaultValue={t?.subject} />
            </label>
            <label className="wide">
              Description
              <textarea
                rows={4}
                name="description"
                required
                maxLength={10000}
                defaultValue={t?.description}
              />
            </label>
            {t ? (
              <label>
                Status
                <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
                  <Options
                    values={[t.status, ...transitions[t.status]].filter((s) =>
                      s === 'assigned' ? agent : s === 'open' ? !agent : true,
                    )}
                  />
                </select>
              </label>
            ) : (
              <label>
                Source
                <select name="source">
                  <Options values={sources} />
                </select>
              </label>
            )}
            <label>
              Priority
              <select name="priority" defaultValue={t?.priority ?? 'medium'}>
                <Options values={priorities} />
              </select>
            </label>
            <label>
              Department
              <select
                value={dept}
                onChange={(e) => {
                  const id = e.target.value;
                  setDept(id);
                  if (id && !departments.find((d) => d.id === id)?.members.includes(agent))
                    assign('');
                }}
              >
                <option value="">No department</option>
                {departments
                  .filter((d) => d.active || d.id === t?.departmentId)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                      {d.active ? '' : ' (archived)'}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Assignee
              <select value={agent} onChange={(e) => assign(e.target.value)}>
                <option value="">Unassigned</option>
                {agents
                  .filter((a) => !roster || roster.members.includes(a.id) || a.id === agent)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} · {a.workload} active
                    </option>
                  ))}
              </select>
            </label>
            <label className="wide">
              Category
              <select name="category" defaultValue={t?.categoryId ?? ''}>
                <option value="">Uncategorized</option>
                {categories
                  .filter((c) => c.active || c.id === t?.categoryId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
            <Custom target="ticket" tags={t?.tags} values={t?.fields} />
            <label className="wide">
              Internal note
              <textarea
                rows={2}
                name="note"
                maxLength={5000}
                placeholder="Visible only to your team"
              />
            </label>
            <Submit mutation={save}>{t ? 'Save changes' : 'Create ticket'}</Submit>
          </form>
          {t && <Timeline ticket={t} />}
        </div>
      )}
    </>
  );
}
function Timeline({ ticket }: { ticket: Ticket }) {
  const [page, change] = useState(1);
  const { agents, categories, departments } = useDesk();
  const list = useRead<Page<Activity>>('/tickets/' + ticket.id + '/activity?page=' + page);
  function describe(key: string, v: string) {
    const entities = { agentId: agents, departmentId: departments, categoryId: categories };
    if (Object.hasOwn(entities, key)) {
      const items = entities[key as keyof typeof entities];
      return (
        label(key.slice(0, -2)) +
        ' · ' +
        (items.find((i) => i.id === v)?.name ?? (v ? 'Inactive' : 'None'))
      );
    }
    return label(key) + ' · ' + label(v);
  }
  return (
    <section className="sd-panel sd-log">
      <ServiceClock ticket={ticket} />
      <h2>Activity</h2>
      {!list.data || list.error ? (
        <State error={list.error} retry={list.refetch} />
      ) : (
        <>
          {list.data.items.map((a) => (
            <article key={a.version}>
              <strong>{a.actor}</strong>{' '}
              {a.version === 1
                ? 'created the ticket'
                : Object.keys(a.changes).length
                  ? 'updated the ticket'
                  : 'added a note'}
              <small>
                <DateStamp value={a.createdAt} />
              </small>
              {Object.entries(a.changes).map(([key, v]) => (
                <p key={key}>{describe(key, v)}</p>
              ))}
              {a.note && <blockquote>{a.note}</blockquote>}
            </article>
          ))}
          <Pager page={page} more={list.data.more} change={change} />
        </>
      )}
    </section>
  );
}
