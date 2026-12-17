import { useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, RotateCw } from 'lucide-react';
import {
  strategies,
  triggers,
  priorities,
  statuses,
  type Overview,
  type Policy,
  type AgentPolicy,
  type Target,
  type Rule,
} from '@supportflow/contracts';
import { api } from '../../app/client';
import { DateStamp, Options, State, label, split, useDesk } from '../support/shared';

const strategyNames: Record<Policy['strategy'], string> = {
  manual: 'Manual assignment',
  round_robin: 'Round robin',
  least_busy: 'Fewest active tickets',
  department: 'Department only',
  skills: 'Match ticket tags to skills',
  available: 'Online agents only',
};
const newRule: Rule = {
  trigger: 'created',
  name: 'Notify leads',
  priority: 'urgent',
  departmentId: null,
  tag: '',
  setPriority: null,
  setAgent: null,
  setDepartment: null,
  setStatus: null,
  addTag: '',
  notify: true,
};
const newTarget: Target = {
  priority: 'high',
  categoryId: null,
  departmentId: null,
  response: 60,
  resolution: 480,
  warning: 15,
};
export default function Automation() {
  const { base } = useDesk();
  const query = useQuery({
    queryKey: [base, 'automation'],
    queryFn: () => api<Overview>(base + '/automation'),
    refetchInterval: 30000,
  });
  const retry = useMutation({
    mutationFn: () => api(base + '/automation/retry', {}),
    onSuccess: () => query.refetch(),
  });
  const data = query.data;
  if (!data || query.error) return <State error={query.error} retry={query.refetch} />;
  return (
    <>
      <div className="sd-head">
        <h1>Automation</h1>
        <button className="sd-outline" onClick={() => void query.refetch()}>
          <RotateCw size={16} />
          Refresh
        </button>
      </div>
      <div className="au-stats">
        {[
          ['Active targets', data.active],
          ['Met', data.met],
          ['Breached', data.breaches],
          ['Pending events', data.pending],
          ['Failed', data.failed],
        ].map(([name, value]) => (
          <div key={name}>
            <small>{name}</small>
            <b>{value}</b>
          </div>
        ))}
      </div>
      {!!data.failed && (
        <button className="sd-outline" disabled={retry.isPending} onClick={() => retry.mutate()}>
          Retry failed events and emails
        </button>
      )}
      {retry.error && <p role="alert">Could not schedule retries.</p>}
      <Editor policy={data.policy} refresh={() => query.refetch()} />
      <section className="sd-panel sd-pick">
        <h2>Recent activity</h2>
        {!data.runs.length && (
          <p>Rule matches, routing decisions and deadline alerts appear here.</p>
        )}
        {data.runs.map((r, i) => (
          <div key={i} className="au-log">
            <strong>{r.number}</strong>
            <span>
              {label(r.event)} · {r.outcome}
            </span>
            <small>
              <DateStamp value={r.at} />
            </small>
          </div>
        ))}
      </section>
    </>
  );
}
function Editor({ policy, refresh }: { policy: Policy; refresh: () => Promise<unknown> }) {
  const { agents, base } = useDesk();
  const [tab, show] = useState('Routing');
  const [reset, resetFields] = useState(0);
  const [draft, set] = useState<Policy>();
  const p = draft ?? policy;
  const edit = (change: Partial<Policy>) => set({ ...p, ...change });
  const save = useMutation({
    mutationFn: () => api(base + '/automation', p, 'PUT'),
    onSuccess: async () => {
      await refresh();
      set(undefined);
    },
  });
  const override = (a: AgentPolicy, change: Partial<AgentPolicy>) =>
    edit({ agents: [...p.agents.filter((v) => v.id !== a.id), { ...a, ...change }] });
  const invalid =
    p.targets.some((t) => t.response > t.resolution || t.warning >= t.response) ||
    new Set(p.targets.map((t) => [t.priority, t.departmentId, t.categoryId].join('/'))).size !==
      p.targets.length;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <div className="sd-tabs">
        {['Routing', 'Service targets', 'Rules'].map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => show(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Routing' ? (
        <section className="sd-panel sd-form">
          <label>
            Assignment strategy
            <select
              value={p.strategy}
              onChange={(e) => edit({ strategy: e.target.value as Policy['strategy'] })}
            >
              {strategies.map((s) => (
                <option key={s} value={s}>
                  {strategyNames[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="sd-check">
            <input
              type="checkbox"
              checked={p.onlyOnline}
              onChange={(e) => edit({ onlyOnline: e.target.checked })}
            />
            Require online presence
          </label>
          <label className="sd-check wide">
            <input
              type="checkbox"
              checked={p.businessHours}
              onChange={(e) => edit({ businessHours: e.target.checked })}
            />
            Use business hours and holidays for routing and deadlines
          </label>
          <p className="wide">
            Automatic routing respects department rosters and capacity. If nobody qualifies, tickets
            stay unassigned for another attempt. Agents are online while their workspace is active.
          </p>
          <div className="wide">
            <h2>Agent eligibility</h2>
            <p>
              Use local shifts such as 09:00-17:00 or leave blank for all hours. Skills match ticket
              tags.
            </p>
          </div>
          {agents.map((m) => {
            const a = p.agents.find((v) => v.id === m.id) ?? {
              id: m.id,
              enabled: true,
              capacity: 10,
              shift: '',
              skills: [],
            };
            return (
              <div className="wide au-agent" key={m.id}>
                <label className="sd-check">
                  <input
                    type="checkbox"
                    checked={a.enabled}
                    onChange={(e) => override(a, { enabled: e.target.checked })}
                  />
                  {m.name} · {m.workload} active
                </label>
                <label>
                  Capacity
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={a.capacity || ''}
                    onChange={(e) => override(a, { capacity: Number(e.target.value) })}
                  />
                </label>
                <label>
                  Daily shift
                  <input
                    placeholder="All hours"
                    value={a.shift}
                    onChange={(e) => override(a, { shift: e.target.value })}
                  />
                </label>
                <label>
                  Skills
                  <input
                    placeholder="Billing, returns"
                    defaultValue={a.skills.join(', ')}
                    key={p.version + '-' + reset}
                    onChange={(e) => override(a, { skills: split(e.target.value) })}
                  />
                </label>
              </div>
            );
          })}
        </section>
      ) : tab === 'Service targets' ? (
        <>
          <p>
            Targets apply to new and active SLA cycles. Waiting for the customer pauses the clock. A
            department match takes precedence over a category match.
          </p>
          {p.targets.map((t, i) => (
            <TargetRow
              key={i}
              target={t}
              update={(d) =>
                edit({ targets: p.targets.map((v, n) => (n === i ? { ...v, ...d } : v)) })
              }
              remove={() => edit({ targets: p.targets.filter((_, n) => n !== i) })}
            />
          ))}
          <Add
            disabled={p.targets.length >= 40}
            action={() => edit({ targets: [...p.targets, newTarget] })}
          >
            Add service target
          </Add>
        </>
      ) : (
        <>
          <p>
            Rules run once in order. Leave conditions empty to match any value. Automated edits do
            not start another rule pass.
          </p>
          {p.rules.map((r, i) => (
            <RuleRow
              key={i}
              rule={r}
              update={(d) => edit({ rules: p.rules.map((v, n) => (n === i ? { ...v, ...d } : v)) })}
              remove={() => edit({ rules: p.rules.filter((_, n) => n !== i) })}
            />
          ))}
          <Add
            disabled={p.rules.length >= 20}
            action={() =>
              edit({ rules: [...p.rules, { ...newRule, name: 'Rule ' + (p.rules.length + 1) }] })
            }
          >
            Add rule
          </Add>
        </>
      )}
      {invalid && (
        <p role="alert">
          Choose unique scopes. The warning must be shorter than the first response target, and
          resolution must allow at least that much time.
        </p>
      )}
      {draft && policy.version !== draft.version && (
        <p role="alert">Another administrator saved changes. Discard your draft to reload.</p>
      )}
      <div className="au-save">
        <button
          className="sf-btn"
          disabled={!draft || invalid || save.isPending || p.version !== policy.version}
        >
          Save automation
        </button>
        {draft && (
          <button
            type="button"
            onClick={() => {
              set(undefined);
              save.reset();
              resetFields(reset + 1);
            }}
          >
            Discard draft
          </button>
        )}
        {save.isSuccess && !draft && <span role="status">Settings saved</span>}
        {save.error && (
          <p role="alert">
            Unable to save. Check shift times, active agents and departments, and include an action
            in each rule.
          </p>
        )}
      </div>
    </form>
  );
}
function Add({
  disabled,
  action,
  children,
}: {
  disabled: boolean;
  action: () => void;
  children: ReactNode;
}) {
  return (
    <button className="sd-outline au-add" type="button" disabled={disabled} onClick={action}>
      <Plus size={16} />
      {children}
    </button>
  );
}
function Choice({
  name,
  value,
  items,
  placeholder,
  change,
}: {
  name: string;
  value: string | null;
  items: { name: string; id: string }[];
  placeholder?: string;
  change: (v: string | null) => void;
}) {
  return (
    <label>
      {name}
      <select value={value ?? ''} onChange={(e) => change(e.target.value || null)}>
        <option value="">{placeholder ?? 'Any'}</option>
        {items.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
      </select>
    </label>
  );
}
function TargetRow({
  target: t,
  update,
  remove,
}: {
  target: Target;
  update: (t: Partial<Target>) => void;
  remove: () => void;
}) {
  const { categories, departments } = useDesk();
  return (
    <div className="sd-panel sd-form au-grid">
      <label>
        Priority
        <select
          value={t.priority}
          onChange={(e) => update({ priority: e.target.value as Target['priority'] })}
        >
          <Options values={priorities} />
        </select>
      </label>
      <Choice
        name="Department"
        value={t.departmentId}
        items={departments.filter((d) => d.active)}
        change={(departmentId) => update({ departmentId })}
      />
      <Choice
        name="Category"
        value={t.categoryId}
        items={categories.filter((c) => c.active)}
        change={(categoryId) => update({ categoryId })}
      />
      {(['response', 'resolution', 'warning'] as const).map((k) => (
        <label key={k}>
          {k === 'response' ? 'First response' : k === 'warning' ? 'Warn before' : label(k)} (min)
          <input
            type="number"
            min={k === 'warning' ? 0 : 1}
            max={k === 'warning' ? 1440 : 43200}
            required
            value={t[k]}
            onChange={(e) => update({ [k]: Number(e.target.value) })}
          />
        </label>
      ))}
      <button type="button" onClick={remove}>
        Remove target
      </button>
    </div>
  );
}
function RuleRow({
  rule: r,
  update,
  remove,
}: {
  rule: Rule;
  update: (r: Partial<Rule>) => void;
  remove: () => void;
}) {
  const { agents, departments } = useDesk();
  const depts = departments.filter((d) => d.active);
  const values = priorities.map((id) => ({ id, name: label(id) }));
  return (
    <div className="sd-panel sd-form au-grid">
      <label>
        Name
        <input
          value={r.name}
          required
          maxLength={64}
          onChange={(e) => update({ name: e.target.value })}
        />
      </label>
      <label>
        Trigger
        <select
          value={r.trigger}
          onChange={(e) => update({ trigger: e.target.value as Rule['trigger'] })}
        >
          <Options values={triggers} />
        </select>
      </label>
      <button type="button" onClick={remove}>
        Remove rule
      </button>
      <Choice
        name="If priority is"
        value={r.priority}
        items={values}
        change={(priority) => update({ priority: priority as Rule['priority'] })}
      />
      <Choice
        name="In department"
        value={r.departmentId}
        items={depts}
        change={(departmentId) => update({ departmentId })}
      />
      <label>
        Has tag
        <input value={r.tag} maxLength={40} onChange={(e) => update({ tag: e.target.value })} />
      </label>
      <Choice
        name="Set priority"
        value={r.setPriority}
        items={values}
        placeholder="Keep current"
        change={(v) => update({ setPriority: v as Rule['setPriority'] })}
      />
      <Choice
        name="Route to"
        value={r.setDepartment}
        items={depts}
        placeholder="Keep current"
        change={(setDepartment) => update({ setDepartment })}
      />
      <Choice
        name="Assign to"
        value={r.setAgent}
        items={agents}
        placeholder="Keep routing"
        change={(setAgent) => update({ setAgent })}
      />
      <Choice
        name="Change status"
        value={r.setStatus}
        items={statuses.map((id) => ({ id, name: label(id) }))}
        placeholder="Keep current"
        change={(v) => update({ setStatus: v as Rule['setStatus'] })}
      />
      <label>
        Add tag
        <input
          maxLength={40}
          value={r.addTag}
          onChange={(e) => update({ addTag: e.target.value })}
        />
      </label>
      <label className="sd-check">
        <input
          type="checkbox"
          checked={r.notify}
          onChange={(e) => update({ notify: e.target.checked })}
        />
        Notify leads and assignee
      </label>
    </div>
  );
}
