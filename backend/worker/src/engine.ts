import type { Transaction } from '@supportflow/database';
import { automationSchema, initialPolicy } from '@supportflow/config';
import {
  transitions,
  type Ticket,
  type Policy,
  type Trigger,
  type AgentPolicy,
} from '@supportflow/contracts';
import { available, type Calendar } from './calendar';

export type Item = Pick<
  Ticket,
  | 'id'
  | 'version'
  | 'status'
  | 'priority'
  | 'departmentId'
  | 'categoryId'
  | 'agentId'
  | 'number'
  | 'tags'
>;
export interface Context {
  tx: Transaction;
  business: string;
  policy: Policy;
  calendar: Calendar;
  actor: string | null;
  cursor: string | null;
}
export async function context(tx: Transaction, business: string): Promise<Context | undefined> {
  await tx.scope('business_id', business);
  await tx.rows('SELECT pg_advisory_xact_lock(hashtextextended($1,55))', [business]);
  const row = await tx.one<
    Calendar & { policy: unknown; actor: string | null; cursor: string | null }
  >(
    `SELECT b.timezone, coalesce(s.hours,'["09:00-17:00","09:00-17:00","09:00-17:00","09:00-17:00","09:00-17:00","closed","closed"]'::jsonb) hours,
 ARRAY(SELECT to_char(d,'YYYY-MM-DD') FROM unnest(s.holidays) d) holidays,a.policy,
 CASE WHEN m.active AND m.role IN ('owner','admin') THEN m.user_id END actor,a.cursor_id cursor
 FROM businesses b LEFT JOIN support_settings s ON s.business_id=b.id
 LEFT JOIN automation_settings a ON a.business_id=b.id LEFT JOIN business_members m ON m.business_id=b.id AND m.user_id=a.configured_by
 WHERE b.id=$1 AND b.active FOR SHARE OF b`,
    [business],
  );
  if (!row) return;
  const policy = row.actor ? automationSchema.parse(row.policy) : initialPolicy;
  return { business, tx, calendar: row, actor: row.actor, cursor: row.cursor, policy };
}
export async function item({ tx, business }: Context, id: string) {
  return tx.one<Item>(
    `SELECT id,version,number,status,priority,tags,department_id "departmentId",category_id "categoryId",agent_id "agentId" FROM tickets WHERE business_id=$1 AND id=$2 FOR UPDATE`,
    [business, id],
  );
}
export async function log(ctx: Context, t: Item | undefined, event: string, outcome: string) {
  await ctx.tx.rows(
    'INSERT INTO automation_runs (business_id,ticket_id,event,outcome) VALUES($1,$2,$3,$4)',
    [ctx.business, t?.id, event, outcome],
  );
}
export async function notify(
  { tx, business }: Context,
  t: Item | undefined,
  key: string,
  message: string,
  extra?: string | null,
) {
  await tx.rows(
    `INSERT INTO notifications(business_id,user_id,ticket_id,dedupe,message,visible,delivery)
 SELECT m.business_id,m.user_id,$2,$3,$4,coalesce(p.in_app,true),CASE WHEN p.email THEN 'pending' ELSE 'none' END
 FROM business_members m LEFT JOIN notification_preferences p USING(business_id,user_id)
 WHERE m.business_id=$1 AND m.active AND (m.role IN ('owner','admin','manager') OR m.user_id=$5 OR m.user_id=$6)
 AND (coalesce(p.in_app,true) OR p.email) ON CONFLICT DO NOTHING`,
    [business, t?.id, key, t ? t.number + ' · ' + message : message, t?.agentId, extra],
  );
}
interface Candidate extends AgentPolicy {
  load: number;
  online: boolean;
}
type Selection = (agents: Candidate[], cursor: string | null) => Candidate | undefined;
const least: Selection = (rows) =>
  rows.sort((a, b) => a.load - b.load || a.id.localeCompare(b.id))[0];
const strategies: Record<Policy['strategy'], Selection> = {
  manual: () => undefined,
  least_busy: least,
  available: least,
  department: least,
  skills: least,
  round_robin: (rows, cursor) => rows.find((a) => !cursor || a.id > cursor) ?? rows[0],
};
export function pick(
  policy: Policy,
  agents: Candidate[],
  cursor: string | null,
  t: Item,
  calendar: Calendar,
  now: Date,
) {
  if (policy.strategy === 'department' && !t.departmentId) return;
  const eligible = agents.filter(
    (a) =>
      a.enabled &&
      a.load < a.capacity &&
      (!(policy.onlyOnline || policy.strategy === 'available') || a.online) &&
      available(calendar, a.shift, policy.businessHours, now) &&
      (policy.strategy !== 'skills' ||
        a.skills.some((skill) => t.tags.some((tag) => tag.toLowerCase() === skill.toLowerCase()))),
  );
  return strategies[policy.strategy](eligible, cursor);
}
async function candidates({ business, tx, policy }: Context, dept: string | null) {
  const rows = await tx.rows<{ id: string; load: number; online: boolean }>(
    `SELECT m.user_id id,
 EXISTS(SELECT 1 FROM agent_presence p WHERE p.business_id=$1 AND p.user_id=m.user_id AND last_seen>now()-interval '90 seconds') online,
 (SELECT count(*)::int FROM tickets t WHERE t.business_id=$1 AND t.agent_id=m.user_id AND t.status NOT IN ('resolved','closed')) load
 FROM business_members m WHERE m.business_id=$1 AND m.active AND
 ($2::uuid IS NULL OR EXISTS (SELECT 1 FROM department_members d JOIN departments g ON g.business_id=d.business_id AND g.id=d.department_id
 WHERE d.business_id=$1 AND d.user_id=m.user_id AND d.department_id=$2 AND g.active)) ORDER BY m.user_id FOR SHARE OF m`,
    [business, dept],
  );
  return rows.map((row) => ({
    capacity: 10,
    enabled: true,
    skills: [],
    shift: '',
    ...policy.agents.find((a) => a.id === row.id),
    ...row,
  }));
}
export async function automate(
  ctx: Context,
  t: Item,
  triggers: Trigger[],
  key: string,
  auto: boolean,
) {
  const { tx, business, policy, actor } = ctx;
  if (!actor) return;
  const original = { ...t };
  const terminal = () => t.status === 'closed' || t.status === 'resolved';
  let alert = false;
  // Evaluate each rule at most once. Machine changes never generate a new rule pass.
  for (const r of policy.rules) {
    if (
      !triggers.includes(r.trigger) ||
      (r.priority && r.priority !== t.priority) ||
      (r.departmentId && r.departmentId !== t.departmentId) ||
      (r.tag && !t.tags.includes(r.tag))
    )
      continue;
    if (r.setDepartment && !terminal() && r.setDepartment !== t.departmentId) {
      const valid = await tx.one(
        'SELECT 1 FROM departments WHERE business_id=$1 AND id=$2 AND active FOR SHARE',
        [business, r.setDepartment],
      );
      if (!valid) {
        await log(ctx, t, r.name, 'Skipped unavailable department');
        continue;
      }
      t.departmentId = r.setDepartment;
      t.agentId = null;
      if (t.status === 'assigned') t.status = 'open';
    }
    if (r.setAgent && !terminal() && r.setAgent !== t.agentId) {
      const target = (await candidates(ctx, t.departmentId)).find((a) => a.id === r.setAgent);
      if (!target?.enabled || target.load >= target.capacity) {
        await log(ctx, t, r.name, 'Agent unavailable or at capacity');
      } else {
        t.agentId = r.setAgent;
        if (t.status === 'open') t.status = 'assigned';
      }
    }
    if (r.setPriority) t.priority = r.setPriority;
    if (r.addTag && !t.tags.includes(r.addTag) && t.tags.length < 20)
      t.tags = [...t.tags, r.addTag];
    if (
      r.setStatus &&
      transitions[t.status].includes(r.setStatus) &&
      !(r.setStatus === 'assigned' && !t.agentId) &&
      !(r.setStatus === 'open' && t.agentId)
    )
      t.status = r.setStatus;
    alert ||= r.notify;
    await log(ctx, t, r.trigger, 'Matched ' + r.name);
  }
  if (auto && !terminal() && !t.agentId && policy.strategy !== 'manual') {
    const chosen = pick(
      policy,
      await candidates(ctx, t.departmentId),
      ctx.cursor,
      t,
      ctx.calendar,
      new Date(),
    );
    if (chosen) {
      t.agentId = chosen.id;
      if (t.status === 'open' || t.status === 'reopened') t.status = 'assigned';
      await tx.rows('UPDATE automation_settings SET cursor_id=$2 WHERE business_id=$1', [
        business,
        t.agentId,
      ]);
    }
    await log(
      ctx,
      t,
      policy.strategy,
      chosen ? 'Assigned ' + chosen.id : 'Queued without an eligible agent',
    );
  }
  const diff: Record<string, string> = {};
  for (const k of ['status', 'priority', 'departmentId', 'agentId'] as const)
    if (t[k] !== original[k]) diff[k] = t[k] ?? '';
  if (t.tags !== original.tags) diff.tags = 'updated';
  if (Object.keys(diff).length) {
    await tx.rows(
      `UPDATE tickets SET status=$3,priority=$4,department_id=$5,agent_id=$6,tags=$7,updated_by=$8,
 resolved_at=CASE WHEN $3 IN ('resolved','closed') THEN coalesce(resolved_at,now()) END,
 routing_retry=CASE WHEN $6::uuid IS NOT NULL THEN NULL ELSE now()+interval '5 minutes' END,
 version=version+1,updated_at=clock_timestamp() WHERE business_id=$1 AND id=$2`,
      [business, t.id, t.status, t.priority, t.departmentId, t.agentId, t.tags, actor],
    );
    t.version++;
    await tx.rows(
      `INSERT INTO ticket_activities (business_id,ticket_id,version,actor_id,changes,note) VALUES($1,$2,$3,$4,$5,'Automated workspace action')`,
      [business, t.id, t.version, actor, diff],
    );
    await tx.rows(
      `WITH a AS (INSERT INTO audit_logs (business_id,actor_id,event,resource_id,version) VALUES($1,$2,'automation.applied',$3,$4) RETURNING business_id,id)
 INSERT INTO outbox_events(business_id,id,published_at) SELECT business_id,id,now() FROM a`,
      [business, actor, t.id, t.version],
    );
  }
  if (alert || original.agentId !== t.agentId)
    await notify(
      ctx,
      t,
      key + '-actions',
      t.agentId !== original.agentId ? 'Assignment changed' : 'Rule matched',
      original.agentId,
    );
}
