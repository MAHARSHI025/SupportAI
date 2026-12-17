import { transitions, type Activity, type Revision, type Ticket } from '@supportflow/contracts';
import { check, current, found, page, record, size, validateFields, type Context } from './context';
import type { TicketDto, TicketsQuery, PageDto } from './dto';

const select = `SELECT t.id,t.number,t.version,t.customer_id "customerId",c.name "customerName",t.subject,t.description,
 t.status,t.priority,t.source,t.agent_id "agentId",t.department_id "departmentId",t.category_id "categoryId",
 t.tags,t.fields,t.resolved_at "resolvedAt",t.created_at "createdAt",t.updated_at "updatedAt",t.created_by "createdBy",t.updated_by "updatedBy"
 FROM tickets t JOIN customers c ON c.business_id=t.business_id AND c.id=t.customer_id WHERE t.business_id=$1`;
export async function tickets({ tx, business }: Context, q: TicketsQuery) {
  return page(
    await tx.rows<Ticket>(
      `${select}
 AND ($2::text IS NULL OR t.status=$2) AND ($3::text IS NULL OR t.priority=$3)
 AND ($4::uuid IS NULL OR t.customer_id=$4) AND ($5::uuid IS NULL OR t.agent_id=$5)
 AND ($6::uuid IS NULL OR t.department_id=$6) AND ($7::uuid IS NULL OR t.category_id=$7)
 AND (NOT $8 OR t.agent_id IS NULL)
 AND ($9='' OR strpos(lower(concat_ws(' ',t.number,t.subject,t.description,c.name,c.email,array_to_string(t.tags,' '))),lower($9))>0)
 ORDER BY t.updated_at DESC,t.id LIMIT $10 OFFSET $11`,
      [
        business,
        q.status,
        q.priority,
        q.customerId,
        q.agentId,
        q.departmentId,
        q.categoryId,
        !!q.unassigned,
        q.q,
        size + 1,
        (q.page - 1) * size,
      ],
    ),
  );
}
export async function ticket({ tx, business }: Context, id: string) {
  return found(await tx.one<Ticket>(select + ' AND t.id=$2', [business, id]));
}
export async function activities(ctx: Context, id: string, q: PageDto) {
  const { tx, business } = ctx;
  await ticket(ctx, id);
  return page(
    await tx.rows<Activity>(
      `SELECT a.version,u.name actor,a.changes,a.note,a.created_at "createdAt"
 FROM ticket_activities a JOIN users u ON u.id=a.actor_id WHERE a.business_id=$1 AND ticket_id=$2
 ORDER BY version DESC LIMIT $3 OFFSET $4`,
      [business, id, size + 1, (q.page - 1) * size],
    ),
  );
}
async function route({ tx, business }: Context, d: TicketDto, old?: Ticket) {
  if (d.categoryId && d.categoryId !== old?.categoryId)
    check(
      await tx.one(
        'SELECT 1 FROM ticket_categories WHERE business_id=$1 AND id=$2 AND active FOR SHARE',
        [business, d.categoryId],
      ),
    );
  if (old && d.departmentId === old.departmentId && d.agentId === old.agentId) return;
  if (d.departmentId)
    check(
      await tx.one(
        'SELECT 1 FROM departments WHERE business_id=$1 AND id=$2 AND active FOR SHARE',
        [business, d.departmentId],
      ),
    );
  if (d.agentId) {
    check(
      await tx.one(
        'SELECT 1 FROM business_members WHERE business_id=$1 AND user_id=$2 AND active FOR SHARE',
        [business, d.agentId],
      ),
    );
    if (d.departmentId)
      check(
        await tx.one(
          'SELECT 1 FROM department_members WHERE business_id=$1 AND department_id=$2 AND user_id=$3',
          [business, d.departmentId, d.agentId],
        ),
      );
  }
}
function changes(d: TicketDto, old?: Ticket) {
  const result: Record<string, string> = {};
  for (const key of ['status', 'priority', 'agentId', 'categoryId', 'departmentId'] as const) {
    if (old ? d[key] !== old[key] : d[key] !== null) result[key] = d[key] ?? '';
  }
  if (old) {
    for (const key of ['subject', 'description', 'tags'] as const)
      if (JSON.stringify(old[key]) !== JSON.stringify(d[key])) result[key] = 'updated';
    if (
      [...Object.keys(d.fields), ...Object.keys(old.fields)].some(
        (key) => d.fields[key] !== old.fields[key],
      )
    )
      result.fields = 'updated';
  }
  return result;
}
export async function saveTicket(ctx: Context, d: TicketDto, id?: string) {
  const { tx, business, actor } = ctx;
  check(Boolean(id) === d.version > 0);
  const old = id ? await ticket(ctx, id) : undefined;
  if (old) {
    current(old, d.version);
    check(old.customerId === d.customerId && old.source === d.source);
    check(old.status === d.status || transitions[old.status].includes(d.status));
  } else {
    check(d.status === (d.agentId ? 'assigned' : 'open'));
    check(
      await tx.one(
        'SELECT 1 FROM customers WHERE business_id=$1 AND id=$2 AND active FOR NO KEY UPDATE',
        [business, d.customerId],
      ),
    );
  }
  check(d.status !== 'assigned' || d.agentId);
  check(d.status !== 'open' || !d.agentId);
  await route(ctx, d, old);
  d.fields = await validateFields(ctx, 'ticket', d.fields, old?.fields);
  const diff = changes(d, old);
  check(Object.keys(diff).length || d.note);
  const values = [
    business,
    actor,
    d.subject,
    d.description,
    d.priority,
    d.status,
    d.departmentId,
    d.categoryId,
    d.agentId,
    d.tags,
    d.fields,
  ];
  let row: Revision | undefined;
  if (id) {
    row = await tx.one<Revision>(
      `UPDATE tickets SET updated_by=$2,subject=$3,description=$4,priority=$5,status=$6,department_id=$7,
 category_id=$8,agent_id=$9,tags=$10,fields=$11,updated_at=clock_timestamp(),version=version+1,
 routing_retry=CASE WHEN $9::uuid IS NOT NULL THEN NULL
 WHEN $6='reopened' OR department_id IS DISTINCT FROM $7 THEN now()+interval '1 minute'
 WHEN agent_id IS NOT NULL THEN NULL ELSE routing_retry END,
 resolved_at=CASE WHEN $6 IN ('resolved','closed') THEN coalesce(resolved_at,clock_timestamp()) END
 WHERE business_id=$1 AND id=$12 AND version=$13 RETURNING id,version`,
      [...values, id, d.version],
    );
  } else {
    row = await tx.one<Revision>(
      `WITH counter AS (
 INSERT INTO ticket_counters(business_id,last_number) VALUES($1,1) ON CONFLICT(business_id)
 DO UPDATE SET last_number=ticket_counters.last_number+1 RETURNING last_number::text n)
 INSERT INTO tickets(business_id,updated_by,subject,description,priority,status,department_id,category_id,agent_id,tags,fields,created_by,customer_id,source,number)
 SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$2,$12,$13,
 coalesce((SELECT prefix FROM support_settings WHERE business_id=$1),'SF')||'-'||lpad(n,greatest(5,length(n)),'0') FROM counter
 RETURNING id,version`,
      [...values, d.customerId, d.source],
    );
    await tx.rows(
      `UPDATE customers SET first_interaction=coalesce(first_interaction,clock_timestamp()),last_interaction=clock_timestamp()
 WHERE business_id=$1 AND id=$2`,
      [business, d.customerId],
    );
  }
  const saved = await record(ctx, id ? 'ticket.updated' : 'ticket.created', row);
  await tx.rows(
    `INSERT INTO ticket_activities(business_id,ticket_id,version,actor_id,changes,note)
 VALUES($1,$2,$3,$4,$5,$6)`,
    [business, saved.id, saved.version, actor, diff, d.note],
  );
  return saved;
}
