import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { Stores } from '@supportflow/database';
import { readEnvironment, automationSchema, initialPolicy } from '@supportflow/config';
import { Dispatcher } from '../dist/queue.js';
import { deadline, available, matchTarget } from '../dist/calendar.js';
import { pick } from '../dist/engine.js';
import { Queue } from 'bullmq';
const weekdays = Array(5).fill('09:00-17:00');
const calendar = {
  timezone: 'America/New_York',
  hours: [...weekdays, 'closed', 'closed'],
  holidays: ['2026-03-09'],
};
const target = {
  priority: 'high',
  departmentId: null,
  categoryId: null,
  response: 30,
  resolution: 120,
  warning: 5,
};
const rule = {
  name: 'Review',
  trigger: 'created',
  priority: 'high',
  departmentId: null,
  tag: '',
  setDepartment: null,
  setAgent: null,
  setStatus: null,
  setPriority: null,
  addTag: 'review',
  notify: false,
};
test('deadlines skip holidays, DST, closed days and paused intervals', () => {
  const start = new Date('2026-03-06T21:45:00Z');
  const pauses = [['2026-03-10T13:05:00Z', '2026-03-10T13:10:00Z']];
  assert.equal(deadline(start, 30, pauses, calendar).toISOString(), '2026-03-10T13:20:00.000Z');
  assert.equal(deadline(start, 30, [], { ...calendar, hours: Array(7).fill('closed') }), null);
  assert.equal(available(calendar, '09:00-12:00', true, start), false);
  const specific = { ...target, departmentId: 'one' };
  assert.equal(matchTarget([target, specific], specific), specific);
});
test('rules are bounded and reject executable actions and malformed targets', () => {
  assert.equal(automationSchema.safeParse({ ...initialPolicy, rules: [rule] }).success, true);
  for (const patch of [
    { rules: Array(21).fill(rule) },
    { rules: [{ ...rule, script: 'test' }] },
    { targets: [{ ...target, resolution: 1 }] },
    { targets: [target, target] },
  ]) {
    assert.equal(automationSchema.safeParse({ ...initialPolicy, ...patch }).success, false);
  }
});
test('assignment strategies skip unavailable, full and unskilled agents', () => {
  const a = { id: 'a', enabled: true, load: 0, capacity: 1, online: false, shift: '', skills: [] };
  const b = { ...a, id: 'b', online: true, skills: ['Billing'] };
  const select = (strategy, agents) =>
    pick({ ...initialPolicy, strategy }, agents, 'a', { tags: ['billing'] }, calendar, new Date());
  assert.equal(select('skills', [a, b]), b);
  assert.equal(select('available', [a, b]), b);
  assert.equal(select('round_robin', [a, b]), b);
  assert.equal(select('least_busy', [{ ...a, load: 1 }]), undefined);
  assert.equal(select('manual', [a]), undefined);
});
test(
  'BullMQ replays pending work, enforces capacity, deduplicates retries and reconciles overdue clocks',
  { timeout: 120000 },
  async () => {
    const env = readEnvironment({ ...process.env, NODE_ENV: 'test' });
    const url = new URL(env.DATABASE_URL);
    const redis = new URL(env.REDIS_URL);
    assert.equal(url.hostname, '127.0.0.1');
    assert.equal(url.pathname, '/supportflow');
    assert.equal(redis.hostname, '127.0.0.1');
    const schema = 'phase5_' + randomUUID().replaceAll('-', '');
    const admin = new Stores(env, () => {}, 30000);
    let created = false,
      db,
      dispatcher,
      queue;
    const business = randomUUID(),
      actor = randomUUID(),
      customer = randomUUID(),
      one = randomUUID(),
      two = randomUUID();
    try {
      await admin.transaction(async (tx) => {
        await tx.rows('CREATE SCHEMA ' + schema);
        await tx.rows('SET LOCAL search_path TO ' + schema);
        for (const file of [
          '0001_identity',
          '0002_inbox',
          '0003_support',
          '0004_chat',
          '0005_automation',
        ]) {
          await tx.rows(await readFile('../database/migrations/' + file + '.sql', 'utf8'));
        }
      });
      created = true;
      url.searchParams.set('options', '-c search_path=' + schema);
      db = new Stores({ ...env, DATABASE_URL: url.href }, () => {}, 15000);
      const scoped = (fn) =>
        db.transaction(async (tx) => {
          await tx.scope('business_id', business);
          return fn(tx);
        });
      const policy = {
        ...initialPolicy,
        version: 1,
        strategy: 'round_robin',
        agents: [{ id: actor, enabled: true, skills: [], shift: '', capacity: 1 }],
        rules: [rule],
        targets: [target],
      };
      await scoped(async (tx) => {
        await tx.rows(
          "INSERT INTO users(id,name,email,password_hash) VALUES($1,'Desk','desk@example.test','unused')",
          [actor],
        );
        await tx.rows("INSERT INTO businesses(id,name,timezone) VALUES($1,'Desk','UTC')", [
          business,
        ]);
        await tx.rows(
          "INSERT INTO business_members(business_id,user_id,role) VALUES ($1,$2,'owner')",
          [business, actor],
        );
        await tx.rows(
          'INSERT INTO automation_settings(business_id,version,configured_by,policy) VALUES($1,1,$2,$3)',
          [business, actor, policy],
        );
        await tx.rows(
          `INSERT INTO customers(business_id,id,name,email,phone,country,company,tags,notes,fields) VALUES($1,$2,'Customer','client@example.test','','','','{}','','{}')`,
          [business, customer],
        );
        for (const id of [one, two]) {
          await tx.rows(
            `INSERT INTO tickets(business_id,id,customer_id,number,subject,description,priority,status,source,tags,fields,created_by,updated_by,created_at)
 VALUES($1,$2,$3,$4,'Test','Details','high','open','manual','{}','{}',$5,$5,now()-interval '32 minutes')`,
            [business, id, customer, id, actor],
          );
          await tx.rows("INSERT INTO ticket_activities VALUES ($1,$2,1,$3,'{}','',now())", [
            business,
            id,
            actor,
          ]);
          await tx.rows(
            `WITH e AS (INSERT INTO audit_logs(business_id,id,actor_id,event,resource_id,version) VALUES($1,$2,$3,'ticket.created',$2,1) RETURNING business_id,id) INSERT INTO outbox_events(business_id,id) SELECT * FROM e`,
            [business, id, actor],
          );
        }
      });
      queue = new Queue(schema, {
        connection: {
          host: redis.hostname,
          port: Number(redis.port) || 6379,
          db: Number(redis.pathname.slice(1)) || 0,
          password: redis.password || undefined,
        },
      });
      let errors = 0;
      dispatcher = new Dispatcher(
        db,
        env,
        () => {
          errors++;
        },
        schema,
      );
      const scan = () => dispatcher.scan();
      await Promise.all([scan(), scan()]);
      async function until(sql, expected) {
        for (let i = 0; i < 80; i++) {
          const row = await scoped((tx) => tx.one(sql));
          if (Number(row.n) === expected) return;
          await wait(200);
        }
        const failed = await queue.getFailed();
        assert.fail(
          'Timed out ' +
            sql +
            ' errors ' +
            errors +
            ' ' +
            failed.map((j) => j.failedReason).join(','),
        );
      }
      await until('SELECT count(*) n FROM outbox_events WHERE published_at IS NULL', 0);
      await scan();
      await until("SELECT count(*) n FROM sla_cycles WHERE 'responsebreach'=ANY(alerted)", 2);
      // A future check must wake up through BullMQ, without a second polling pass.
      await scoped((tx) =>
        tx.rows(
          "UPDATE sla_cycles SET dirty=false,next_check=clock_timestamp()+interval '3 seconds' WHERE ticket_id=$1",
          [one],
        ),
      );
      await scan();
      assert.ok((await queue.getDelayedCount()) >= 1);
      await until("SELECT count(*) n FROM sla_cycles WHERE next_check>now()+interval '1 hour'", 2);
      await dispatcher.process({ business, id: one, kind: 'event' });
      await dispatcher.process({ business: randomUUID(), id: two, kind: 'event' });
      await scoped(async (tx) => {
        const rows = await tx.rows('SELECT * FROM tickets');
        assert.equal(rows.filter((t) => t.agent_id === actor).length, 1);
        for (const row of rows) {
          assert.deepEqual(row.tags, ['review']);
          assert.equal(row.version, 2);
        }
        assert.equal(
          (await tx.rows("SELECT * FROM notifications WHERE message LIKE '%response breach%'"))
            .length,
          2,
        );
        const notice = await tx.one(
          "UPDATE notifications SET delivery='pending' WHERE id=(SELECT id FROM notifications LIMIT 1) RETURNING id",
        );
        assert.ok(notice.id);
        await tx.rows("UPDATE tickets SET status='waiting_customer' WHERE id=$1", [one]);
        assert.ok(
          (await tx.one('SELECT paused_at FROM sla_cycles WHERE ticket_id=$1', [one])).paused_at,
        );
        await tx.rows("UPDATE tickets SET status='resolved',resolved_at=now() WHERE id=$1", [one]);
        await tx.rows("UPDATE tickets SET status='reopened',resolved_at=NULL WHERE id=$1", [one]);
        assert.equal(
          (await tx.rows('SELECT * FROM sla_cycles WHERE ticket_id=$1', [one])).length,
          2,
        );
      });
      // Mail must be cancelled if the recipient has not opted in at delivery time.
      await scan();
      await until("SELECT count(*) n FROM notifications WHERE delivery='cancelled'", 1);
      assert.equal(
        (await db.transaction((tx) => tx.rows('SELECT * FROM notifications'))).length,
        0,
      );
    } finally {
      await dispatcher?.close();
      if (queue) {
        await queue.obliterate({ force: true });
        await queue.close();
      }
      await db?.onModuleDestroy();
      if (created) await admin.transaction((tx) => tx.rows('DROP SCHEMA ' + schema + ' CASCADE'));
      await admin.onModuleDestroy();
    }
  },
);
