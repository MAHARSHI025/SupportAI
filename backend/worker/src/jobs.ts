import type { Environment } from '@supportflow/config';
import type { Trigger } from '@supportflow/contracts';
import { createTransport } from 'nodemailer';
import { deadline, matchTarget, type Pauses } from './calendar';
import { item, automate, notify, log, type Context } from './engine';

export interface Work {
  business: string;
  kind: 'event' | 'deadline' | 'chat' | 'email' | 'assign';
  id: string;
  cycle?: number;
}
interface Cycle {
  started_at: Date;
  first_at: Date | null;
  resolved_at: Date | null;
  paused_at: Date | null;
  pauses: Pauses;
  alerted: string[];
  next_check: Date | null;
  dirty: boolean;
}
async function clock(ctx: Context, id: string, n: number) {
  const { business, tx, policy, calendar } = ctx;
  const t = await item(ctx, id);
  if (!t) return;
  const c = await tx.one<Cycle>(
    'SELECT * FROM sla_cycles WHERE business_id=$1 AND ticket_id=$2 AND cycle=$3 FOR UPDATE',
    [business, id, n],
  );
  const now = Date.now();
  if (!c || (!c.dirty && (!c.next_check || c.next_check.getTime() > now))) return;
  const target = matchTarget(policy.targets, t);
  const times: [Date | null, Date | null] = [null, null];
  const pending: number[] = [];
  const triggers: Trigger[] = [];
  const key = 'sla-' + id + '-' + n;
  if (target) {
    const cal = policy.businessHours ? calendar : undefined;
    for (const [index, metric] of (['response', 'resolution'] as const).entries()) {
      const due = deadline(c.started_at, target[metric], c.pauses, cal);
      if (!due) continue;
      times[index] = due;
      const finished = metric === 'response' ? (c.first_at ?? c.resolved_at) : c.resolved_at;
      const until = Math.min(finished?.getTime() ?? now, c.paused_at?.getTime() ?? now);
      const warning = deadline(c.started_at, target[metric] - target.warning, c.pauses, cal)!;
      const stage =
        until >= +due
          ? 'breach'
          : !finished && !c.paused_at && target.warning && until >= +warning
            ? 'warning'
            : null;
      if (stage && !c.alerted.includes(metric + stage)) {
        c.alerted.push(metric + stage);
        triggers.push(stage);
        await notify(ctx, t, key + metric + stage, 'SLA ' + metric + ' ' + stage);
        await log(ctx, t, stage, metric + ' target · cycle ' + n);
      }
      if (!finished && !c.paused_at) {
        if (+due > now) pending.push(+due);
        if (target.warning && +warning > now && !c.alerted.includes(metric + 'warning'))
          pending.push(+warning);
      }
    }
  }
  await tx.rows(
    `UPDATE sla_cycles SET dirty=false,response_due=$4,resolution_due=$5,next_check=$6,alerted=$7 WHERE business_id=$1 AND ticket_id=$2 AND cycle=$3`,
    [business, id, n, ...times, pending.length ? new Date(Math.min(...pending)) : null, c.alerted],
  );
  if (triggers.length && !c.resolved_at) await automate(ctx, t, triggers, key, false);
}
async function outbox(ctx: Context, id: string) {
  const { business, tx } = ctx;
  const event = await tx.one<{
    event: string;
    ticket: string;
    version: number;
    eligible: boolean;
    changes: Record<string, string>;
  }>(
    `SELECT a.event,a.resource_id ticket,a.version,o.eligible,ta.changes FROM outbox_events o
 JOIN audit_logs a USING(business_id,id) LEFT JOIN ticket_activities ta ON ta.business_id=a.business_id AND ta.ticket_id=a.resource_id AND ta.version=a.version
 WHERE o.business_id=$1 AND o.id=$2 AND o.published_at IS NULL AND o.failed_at IS NULL FOR UPDATE OF o`,
    [business, id],
  );
  if (!event) return;
  if (event.eligible && ['ticket.created', 'ticket.updated'].includes(event.event)) {
    const t = await item(ctx, event.ticket);
    if (t && t.version === event.version) {
      const created = event.event === 'ticket.created';
      const triggers: Trigger[] = [created ? 'created' : 'updated'];
      const changed = event.changes ?? {};
      if (changed.agentId) triggers.push('assigned');
      if (changed.status === 'resolved') triggers.push('resolved');
      await automate(
        ctx,
        t,
        triggers,
        id,
        created || changed.status === 'reopened' || 'departmentId' in changed,
      );
      if (
        created ||
        'agentId' in changed ||
        'departmentId' in changed ||
        changed.status === 'resolved'
      )
        await notify(
          ctx,
          t,
          id,
          created ? 'New ticket' : changed.status === 'resolved' ? 'Resolved' : 'Routing changed',
        );
    } else if (t) await log(ctx, t, event.event, 'Superseded revision ' + event.version);
  }
  if (event.eligible && event.event === 'settings.saved')
    await tx.rows('UPDATE sla_cycles SET dirty=true WHERE business_id=$1 AND resolved_at IS NULL', [
      business,
    ]);
  await tx.rows(
    'UPDATE outbox_events SET published_at=clock_timestamp() WHERE business_id=$1 AND id=$2',
    [business, id],
  );
}
async function email(ctx: Context, id: string, env: Environment) {
  const { business, tx } = ctx;
  const data = await tx.one<{
    email: string;
    allowed: boolean;
    message: string;
    ticket_id: string | null;
  }>(
    `SELECT u.email,m.active AND p.email allowed,n.message,n.ticket_id
 FROM notifications n JOIN business_members m USING(business_id,user_id) JOIN users u ON u.id=n.user_id
 LEFT JOIN notification_preferences p USING(business_id,user_id)
 WHERE n.business_id=$1 AND n.id=$2 AND n.delivery='pending' FOR UPDATE OF n`,
    [business, id],
  );
  if (!data) return;
  if (data.allowed) {
    const url = new URL(env.SMTP_URL);
    url.searchParams.set('connectionTimeout', '3500');
    url.searchParams.set('socketTimeout', '5000');
    url.searchParams.set('greetingTimeout', '3500');
    const mail = createTransport(url.href);
    await mail.sendMail({
      from: env.MAIL_FROM,
      to: data.email,
      messageId: '<' + id + '@supportflow.local>',
      subject: 'SupportFlow update',
      text:
        data.message +
        '\n' +
        env.WEB_ORIGIN +
        '/w/' +
        business +
        (data.ticket_id ? '/tickets/' + data.ticket_id : '/inbox'),
    });
  }
  await tx.rows('UPDATE notifications SET delivery=$3 WHERE business_id=$1 AND id=$2', [
    business,
    id,
    data.allowed ? 'sent' : 'cancelled',
  ]);
}
export async function handle(ctx: Context, work: Work, env: Environment) {
  const { tx, business } = ctx;
  if (work.business !== business) throw Error('Scope mismatch');
  switch (work.kind) {
    case 'deadline':
      return clock(ctx, work.id, work.cycle!);
    case 'event':
      return outbox(ctx, work.id);
    case 'email':
      return email(ctx, work.id, env);
    case 'assign': {
      const t = await item(ctx, work.id);
      if (t && !t.agentId && ['open', 'reopened'].includes(t.status) && t.version === work.cycle)
        await automate(ctx, t, [], 'retry-' + t.id + '-' + t.version, true);
      await tx.rows(
        "UPDATE tickets SET routing_retry=now()+interval '5 minutes' WHERE business_id=$1 AND id=$2 AND agent_id IS NULL",
        [business, work.id],
      );
      return;
    }
    case 'chat': {
      const signal = await tx.one<{
        ticket_id: string | null;
        agent_id: string | null;
        kind: 'message' | 'feedback';
      }>(
        'SELECT kind,ticket_id,agent_id FROM chat_signals WHERE business_id=$1 AND signal=$2 AND processed_at IS NULL FOR UPDATE',
        [business, work.id],
      );
      if (!signal) return;
      const t = signal.ticket_id ? await item(ctx, signal.ticket_id) : undefined;
      if (t) await automate(ctx, t, [signal.kind], work.id, false);
      await notify(
        ctx,
        t,
        work.id,
        signal.kind === 'message' ? 'Customer message' : 'Customer rating received',
        signal.agent_id,
      );
      await tx.rows(
        'UPDATE chat_signals SET processed_at=now() WHERE business_id=$1 AND signal=$2',
        [business, work.id],
      );
    }
  }
}
