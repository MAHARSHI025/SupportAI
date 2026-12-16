import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Plus, ContactRound } from 'lucide-react';
import type { Customer, Page } from '@supportflow/contracts';
import {
  Back,
  Custom,
  DateStamp,
  Pager,
  SearchBox,
  State,
  Submit,
  customData,
  useDesk,
  useRead,
  useSave,
  value,
} from './shared';
import { Queue } from './Queue';

export function Customers() {
  const { root } = useDesk();
  const [query, set] = useSearchParams();
  const page = Number(query.get('page') || 1);
  const update = (key: string, v: string) => {
    const params = new URLSearchParams(query);
    params.delete('page');
    params.set(key, v);
    set(params);
  };
  const list = useRead<Page<Customer>>('/customers?' + query);
  return (
    <>
      <div className="sd-head">
        <div>
          <h1>Customers</h1>
          <p>Find contact details and ticket history.</p>
        </div>
        <Link className="sf-btn" to={root + '/customers/new'}>
          <Plus size={17} />
          New customer
        </Link>
      </div>
      <div className="sd-tools sd-filters">
        <SearchBox
          key={query.get('q')}
          value={query.get('q') || ''}
          search={(v) => update('q', v)}
          placeholder="Name, email, phone or tag"
        />
        <select
          aria-label="Customer status"
          value={query.get('state') || 'all'}
          onChange={(e) => update('state', e.target.value)}
        >
          <option value="all">All customers</option>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </select>
        <select
          aria-label="Sort"
          value={query.get('sort') || 'recent'}
          onChange={(e) => update('sort', e.target.value)}
        >
          <option value="recent">Recently updated</option>
          <option value="name">Name A–Z</option>
        </select>
        {query.size > 0 && <button onClick={() => set({})}>Clear</button>}
      </div>
      {!list.data || list.error ? (
        <State error={list.error} retry={list.refetch} />
      ) : (
        <>
          <div className="sd-panel">
            {list.data.items.map((c) => (
              <Link key={c.id} className="sd-contact" to={root + '/customers/' + c.id}>
                <b className="sd-initial">{c.name[0]?.toUpperCase()}</b>
                <div>
                  <strong>{c.name}</strong>
                  <p>{c.email}</p>
                </div>
                <div>
                  <span>{c.company}</span>
                  <p>{c.phone}</p>
                </div>
                <span className={c.active ? 'sd-badge' : 'sd-badge closed'}>
                  {c.active ? 'Active' : 'Archived'}
                </span>
              </Link>
            ))}
            {!list.data.items.length && (
              <div className="sd-empty">
                <ContactRound />
                <h2>No customers found</h2>
                <p>
                  {query.size
                    ? 'Try changing your filters.'
                    : 'Add your first customer to start a support ticket.'}
                </p>
              </div>
            )}
          </div>
          <Pager page={page} more={list.data.more} change={(n) => update('page', String(n))} />
        </>
      )}
    </>
  );
}
export function CustomerProfile() {
  const { customer } = useParams();
  const query = useRead<Customer>('/customers/' + customer);
  if (!query.data || query.error) return <State error={query.error} retry={query.refetch} />;
  return <CustomerForm key={query.data.id + query.data.version} customer={query.data} />;
}
export function CustomerForm({ customer: c }: { customer?: Customer }) {
  const { root, fields } = useDesk();
  const [params] = useSearchParams();
  const returning = params.get('next') === 'ticket';
  const nav = useNavigate();
  const [editing, edit] = useState(!c);
  const save = useSave('/customers' + (c ? '/' + c.id : ''), c ? 'PUT' : 'POST', (row) => {
    if (!c)
      nav(returning ? root + '/tickets/new?customer=' + row.id : root + '/customers/' + row.id, {
        replace: true,
      });
  });
  return (
    <>
      <Back to={root + (returning ? '/tickets/new' : '/customers')}>
        {returning ? 'New ticket' : 'Customers'}
      </Back>
      <div className="sd-head">
        <h1>{c?.name ?? 'New customer'}</h1>
        {c && !editing && (
          <button className="sd-outline" onClick={() => edit(true)}>
            Edit profile
          </button>
        )}
      </div>
      {editing ? (
        <form
          className="sd-form sd-panel"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            save.mutate({
              version: c?.version ?? 0,
              name: value(f, 'name'),
              email: value(f, 'email'),
              phone: value(f, 'phone'),
              country: value(f, 'country').toUpperCase(),
              company: value(f, 'company'),
              notes: value(f, 'notes'),
              active: value(f, 'state') !== 'archived',
              ...customData(f, fields),
            });
          }}
        >
          <label>
            Full name
            <input name="name" required maxLength={120} defaultValue={c?.name} />
          </label>
          <label>
            Email
            <input name="email" type="email" required maxLength={254} defaultValue={c?.email} />
          </label>
          <label>
            Company
            <input name="company" maxLength={100} defaultValue={c?.company} />
          </label>
          <label>
            Phone
            <input name="phone" type="tel" minLength={5} maxLength={30} defaultValue={c?.phone} />
          </label>
          <label>
            Country code
            <input
              name="country"
              pattern="[a-zA-Z]{2}"
              maxLength={2}
              placeholder="IN"
              defaultValue={c?.country}
            />
          </label>
          <label>
            Status
            <select name="state" defaultValue={c?.active === false ? 'archived' : 'active'}>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <Custom target="customer" tags={c?.tags} values={c?.fields} />
          <label className="wide">
            Internal notes
            <textarea name="notes" maxLength={5000} defaultValue={c?.notes} />
          </label>
          <Submit mutation={save}>
            {c ? 'Save profile' : returning ? 'Continue to ticket' : 'Create customer'}
          </Submit>
          {c && (
            <button type="button" onClick={() => edit(false)}>
              Cancel
            </button>
          )}
        </form>
      ) : (
        c && (
          <div className="sd-panel sd-summary">
            <div>
              <small>Contact</small>
              <strong>{c.email}</strong>
              <p>{[c.company, c.phone, c.country].filter(Boolean).join(' · ')}</p>
            </div>
            <div>
              <small>Customer status</small>
              {c.active ? 'Active' : 'Archived'}
              <p>{c.tags.join(' · ')}</p>
            </div>
            <div>
              <small>First ticket</small>
              <DateStamp value={c.firstInteraction} />
            </div>
            <div>
              <small>Latest ticket</small>
              <DateStamp value={c.lastInteraction} />
            </div>
            {fields
              .filter((f) => c.fields[f.id] !== undefined)
              .map((f) => (
                <div key={f.id}>
                  <small>{f.name}</small>
                  {String(c.fields[f.id])}
                </div>
              ))}
            {c.notes && (
              <div className="wide">
                <small>Internal notes</small>
                <p>{c.notes}</p>
              </div>
            )}
          </div>
        )
      )}
      {c && <Queue customer={c} />}
    </>
  );
}
