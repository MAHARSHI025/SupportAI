import type { Pool, PoolClient } from 'pg';

export class Transaction {
  constructor(private readonly client: PoolClient) {}
  async rows<T extends object>(query: string, values: unknown[] = []): Promise<T[]> {
    return (await this.client.query<T>(query, values)).rows;
  }
  async one<T extends object>(query: string, values: unknown[] = []) {
    return (await this.rows<T>(query, values))[0];
  }
  async scope(key: 'user_id' | 'business_id', value: string) {
    // Self-discovery policies span memberships only until a single tenant is selected.
    if (key === 'business_id') await this.rows("SELECT set_config('app.user_id','',true)");
    await this.rows('SELECT set_config($1,$2,true)', ['app.' + key, value]);
  }
}
export async function transact<T>(pool: Pool, work: (tx: Transaction) => Promise<T>) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(new Transaction(client));
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
