import { Queue, Worker, type Job } from 'bullmq';
import type { Environment } from '@supportflow/config';
import type { Stores } from '@supportflow/database';
import { createHash } from 'node:crypto';
import { context } from './engine';
import { handle, type Work } from './jobs';

export class Dispatcher {
  private queue: Queue<Work>;
  private worker: Worker<Work>;
  private timer?: ReturnType<typeof setInterval>;
  private active?: Promise<void>;
  constructor(
    private db: Stores,
    private env: Environment,
    private warn: () => void,
    name = 'supportflow-' + env.NODE_ENV + '-automation',
  ) {
    const url = new URL(env.REDIS_URL);
    const connection = {
      host: url.hostname,
      port: Number(url.port) || 6379,
      db: Number(url.pathname.slice(1)) || 0,
      username: decodeURIComponent(url.username) || undefined,
      password: decodeURIComponent(url.password) || undefined,
      ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
    };
    this.queue = new Queue<Work>(name, {
      connection,
      defaultJobOptions: {
        attempts: 4,
        backoff: { type: 'exponential', delay: 1500 },
        removeOnComplete: true,
        removeOnFail: { age: 86400, count: 500 },
      },
    });
    this.worker = new Worker<Work>(name, (job) => this.process(job.data), {
      connection,
      concurrency: env.WORKER_CONCURRENCY,
    });
    this.worker.on('error', warn);
    this.queue.on('error', warn);
    this.worker.on('failed', (job) => {
      warn();
      if (job) void this.failure(job).catch(warn);
    });
  }
  async process(work: Work) {
    await this.db.transaction(async (tx) => {
      const ctx = await context(tx, work.business);
      if (ctx) await handle(ctx, work, this.env);
    });
  }
  private async failure(job: Job<Work>) {
    const { business, kind, id } = job.data;
    if (kind !== 'event' && kind !== 'email') return;
    await this.db.transaction(async (tx) => {
      await tx.scope('business_id', business);
      if (kind === 'event')
        await tx.rows(
          `UPDATE outbox_events SET attempts=attempts+1,
 failed_at=CASE WHEN attempts>=3 THEN now() END WHERE business_id=$1 AND id=$2 AND published_at IS NULL`,
          [business, id],
        );
      else
        await tx.rows(
          `UPDATE notifications SET attempts=attempts+1, delivery=CASE WHEN attempts>=3 THEN 'failed' ELSE 'pending' END
 WHERE business_id=$1 AND id=$2 AND delivery='pending'`,
          [business, id],
        );
    });
  }
  private async schedule(work: Work, when?: Date, priority = 5) {
    const jobId = createHash('sha256')
      .update(JSON.stringify([work, when?.getTime()]))
      .digest('hex');
    const existing = await this.queue.getJob(jobId);
    if (existing) {
      if (await existing.isFailed()) await existing.retry();
      return;
    }
    await this.queue.add(work.kind, work, {
      jobId,
      delay: when ? Math.max(0, +when - Date.now()) : 0,
      priority,
    });
  }
  async scan() {
    const tenants = await this.db.transaction((tx) =>
      tx.rows<{ business: string }>(
        'SELECT business_id business FROM worker_directory ORDER BY business_id',
      ),
    );
    for (const { business } of tenants) {
      const jobs = await this.db.transaction(async (tx) => {
        await tx.scope('business_id', business);
        if (!(await tx.one('SELECT 1 FROM businesses WHERE active AND id=$1', [business])))
          return [];
        const jobs = await tx.rows<Work & { due: Date | null; rank: number }>(
          `
 (SELECT 'event' kind,id::text,NULL::int cycle,NULL::timestamptz due,3 rank FROM outbox_events WHERE business_id=$1 AND published_at IS NULL AND failed_at IS NULL ORDER BY eligible DESC,created_at LIMIT 60)
 UNION ALL (SELECT 'deadline',ticket_id::text,cycle,CASE WHEN dirty THEN NULL ELSE next_check END,1 FROM sla_cycles WHERE business_id=$1 AND (dirty OR next_check<=now()+interval '1 day') ORDER BY dirty DESC,next_check LIMIT 100)
 UNION ALL (SELECT 'chat',signal,NULL,NULL,2 FROM chat_signals WHERE business_id=$1 AND processed_at IS NULL ORDER BY created_at LIMIT 50)
 UNION ALL (SELECT 'email',id::text,NULL,NULL,6 FROM notifications WHERE business_id=$1 AND delivery='pending' LIMIT 50)
 UNION ALL (SELECT 'assign',id::text,version,NULL,4 FROM tickets WHERE business_id=$1 AND agent_id IS NULL AND status IN ('open','reopened') AND routing_retry<=now()
 AND EXISTS (SELECT 1 FROM automation_settings WHERE business_id=$1 AND policy->>'strategy'<>'manual')
 ORDER BY CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,routing_retry LIMIT 30)`,
          [business],
        );
        return jobs;
      });
      for (const j of jobs)
        await this.schedule(
          { business, kind: j.kind, id: j.id, ...(j.cycle ? { cycle: j.cycle } : {}) },
          j.due ?? undefined,
          j.rank,
        );
    }
  }
  start() {
    const poll = () => {
      if (!this.active)
        this.active = this.scan()
          .catch(this.warn)
          .finally(() => {
            this.active = undefined;
          });
    };
    poll();
    this.timer = setInterval(poll, 5000);
  }
  async close() {
    clearInterval(this.timer);
    await this.active;
    await this.worker.close();
    await this.queue.close();
  }
}
