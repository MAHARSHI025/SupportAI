import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { Pool } from 'pg';
import mongoose from 'mongoose';
import Redis from 'ioredis';
import type { Environment } from '@supportflow/config';
import { transact, Transaction } from './transaction';
export { Transaction };

const timeout = 2000;
export class Stores {
  private readonly pool: Pool;
  private readonly mongo = mongoose.createConnection();
  private readonly redis: Redis;
  private connecting?: Promise<void>;
  private closed = false;

  constructor(
    private readonly env: Environment,
    private readonly warn: (store: string) => void,
    queryTimeout = timeout,
  ) {
    this.pool = new Pool({
      connectionString: env.DATABASE_URL,
      connectionTimeoutMillis: env.NODE_ENV === 'test' ? 15000 : timeout,
      query_timeout: queryTimeout,
      max: 5,
    });
    this.pool.on('error', () => warn('postgres'));
    this.mongo.on('error', () => warn('mongo'));
    this.redis = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      connectTimeout: timeout,
      commandTimeout: timeout,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      retryStrategy: (attempt) => Math.min(500 * attempt, 10000),
    });
    this.redis.on('error', () => warn('redis'));
  }
  transaction<T>(work: (tx: Transaction) => Promise<T>) {
    return transact(this.pool, work);
  }
  async postgres() {
    const result = await drizzle(this.pool).execute(
      sql`select 1 from pg_extension where extname='vector'`,
    );
    if (result.rowCount !== 1) throw new Error('Vector migration required');
  }
  async mongodb() {
    if (this.mongo.readyState === 0 && !this.closed) {
      this.connecting ??= this.mongo
        .openUri(this.env.MONGODB_URI, {
          serverSelectionTimeoutMS: timeout,
          connectTimeoutMS: timeout,
          socketTimeoutMS: timeout,
          maxPoolSize: 5,
          autoIndex: false,
          autoCreate: false,
        })
        .then(() => undefined)
        .finally(() => {
          this.connecting = undefined;
        });
    }
    await this.connecting;
    if (!this.mongo.db) throw new Error('Mongo unavailable');
    await this.mongo.db.command({ ping: 1 }, { timeoutMS: timeout });
  }
  async chatDb(): Promise<mongoose.mongo.Db> {
    if (!this.mongo.db || this.mongo.readyState !== 1) await this.mongodb();
    if (!this.mongo.db) throw new Error('Mongo unavailable');
    return this.mongo.db;
  }
  chatRedis(): Redis {
    const client = this.redis.duplicate({ lazyConnect: false, enableOfflineQueue: true });
    client.on('error', () => this.warn('redis'));
    return client;
  }
  async pingRedis() {
    // The worker probes immediately on boot, before an eager connection would be ready.
    if (this.redis.status === 'wait') await this.redis.connect();
    await this.redis.ping();
  }
  async onModuleDestroy() {
    this.closed = true;
    this.redis.disconnect();
    await Promise.all([this.pool.end(), this.mongo.close()]);
  }
}
