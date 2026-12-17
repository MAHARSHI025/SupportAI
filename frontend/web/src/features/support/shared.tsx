import { createContext, useContext, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { ArrowLeft, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { Catalog, Revision, Values } from '@supportflow/contracts';
import { notify } from '../../app/Feedback';
import { api, cache, explain } from '../../app/client';
import { Skeleton } from '../../app/Skeleton';

export const DeskContext = createContext<
  (Catalog & { base: string; root: string; me: string }) | null
>(null);
export const useDesk = () => useContext(DeskContext)!;
export function useRead<T>(path: string, enabled = true) {
  const { base } = useDesk();
  return useQuery({ queryKey: [base, path], queryFn: () => api<T>(base + path), enabled });
}
export function useSave(path: string, method: string, done?: (row: Revision) => void) {
  const { base } = useDesk();
  return useMutation({
    mutationFn: (body: object) => api<Revision>(base + path, body, method),
    onSuccess: async (row) => {
      await cache.invalidateQueries({ queryKey: [base] });
      if (path === '/settings') await cache.invalidateQueries({ queryKey: ['directory'] });
      const resource = path.split('/')[1]!;
      const names: Record<string, string> = {
        tickets: 'Ticket',
        customers: 'Customer',
        fields: 'Field',
        categories: 'Category',
        departments: 'Department',
        settings: 'Settings',
      };
      notify(
        names[resource] +
          (method === 'POST' && ['tickets', 'customers'].includes(resource)
            ? ' created'
            : ' saved'),
      );
      done?.(row);
    },
  });
}
export function issue(e: unknown) {
  const code = isAxiosError(e) ? e.response?.status : 0;
  if (code === 409)
    return 'This record has changed or the name or email is taken. Reload before retrying an edit.';
  if (code === 400)
    return 'Check required fields, routing, and allowed values. Make at least one change before saving.';
  if (code === 404) return 'This record is unavailable in the current workspace.';
  return explain(e);
}
export function State({ error, retry }: { error: unknown; retry: () => unknown }) {
  return error ? (
    <p role="alert">
      {issue(error)} <button onClick={() => retry()}>Retry</button>
    </p>
  ) : (
    <Skeleton variant="cards" />
  );
}
export function Submit({
  mutation,
  children,
}: {
  mutation: { error: unknown; isPending: boolean; isSuccess: boolean };
  children: ReactNode;
}) {
  return (
    <div className="sd-submit wide">
      <button className="sf-btn" disabled={mutation.isPending}>
        {mutation.isPending ? 'Saving…' : children}
      </button>
      {mutation.error ? <p role="alert">{issue(mutation.error)}</p> : null}
    </div>
  );
}
export function Back({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="sd-back">
      <ArrowLeft size={15} />
      {children}
    </Link>
  );
}
export function label(s: string) {
  return (
    (
      { waiting_customer: 'Waiting for customer', waiting_internal: 'Waiting for team' } as Record<
        string,
        string
      >
    )[s] ?? s.charAt(0).toUpperCase() + s.slice(1).replaceAll('_', ' ')
  );
}
export function Options({ values }: { values: readonly string[] }) {
  return values.map((v) => (
    <option key={v} value={v}>
      {label(v)}
    </option>
  ));
}
export function DateStamp({ value }: { value: string | null }) {
  const { settings } = useDesk();
  return value ? (
    <time dateTime={value} title={settings.timezone}>
      {new Date(value).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: settings.timezone,
      })}
    </time>
  ) : (
    <>—</>
  );
}
export function Pager({
  page,
  more,
  change,
}: {
  page: number;
  more: boolean;
  change: (n: number) => void;
}) {
  if (page === 1 && !more) return null;
  return (
    <div className="sd-pager">
      <button aria-label="Previous page" disabled={page === 1} onClick={() => change(page - 1)}>
        <ChevronLeft />
      </button>
      Page {page}
      <button aria-label="Next page" disabled={!more} onClick={() => change(page + 1)}>
        <ChevronRight />
      </button>
    </div>
  );
}
export function SearchBox({
  value,
  search,
  placeholder,
}: {
  value: string;
  search: (s: string) => void;
  placeholder: string;
}) {
  const [q, set] = useState(value);
  return (
    <form
      className="sd-search"
      onSubmit={(e) => {
        e.preventDefault();
        search(q.trim());
      }}
    >
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        maxLength={120}
        value={q}
        onChange={(e) => {
          set(e.target.value);
          if (!e.target.value) search('');
        }}
      />
      <button aria-label="Search">
        <Search size={17} />
      </button>
    </form>
  );
}
export const value = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
export const split = (s: string) => [
  ...new Set(
    s
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
  ),
];
export function Custom({
  target,
  values,
  tags,
}: {
  target: 'ticket' | 'customer';
  values?: Values;
  tags?: string[];
}) {
  const { fields } = useDesk();
  return (
    <>
      <label className="wide">
        Tags
        <input
          name="tags"
          placeholder="Comma separated, up to 20 tags"
          defaultValue={tags?.join(', ')}
        />
      </label>
      {fields
        .filter((f) => f.target === target && f.active)
        .map((f) => (
          <label key={f.id}>
            {f.name}
            {f.required ? ' *' : ''}
            {f.kind === 'boolean' ? (
              <select required={f.required} name={f.id} defaultValue={String(values?.[f.id] ?? '')}>
                <option value="">Choose…</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            ) : (
              <input
                type={f.kind}
                step={f.kind === 'number' ? 'any' : undefined}
                name={f.id}
                maxLength={500}
                required={f.required}
                defaultValue={String(values?.[f.id] ?? '')}
              />
            )}
          </label>
        ))}
    </>
  );
}
export function customData(form: FormData, fields: Catalog['fields']) {
  const values: Values = {};
  for (const f of fields) {
    const v = value(form, f.id);
    if (v) values[f.id] = f.kind === 'number' ? Number(v) : f.kind === 'boolean' ? v === 'true' : v;
  }
  return { fields: values, tags: split(value(form, 'tags')) };
}
