import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { join } from 'node:path';
import { readEnvironment } from '@supportflow/config';

async function run() {
  const env = readEnvironment();
  const pool = new Pool({
    connectionString: env.DATABASE_URL,
    ssl: env.DATABASE_CA ? { ca: env.DATABASE_CA, rejectUnauthorized: true } : undefined,
    connectionTimeoutMillis: 5000,
  });
  try {
    const client = await pool.connect();
    try {
      const privateSchema = process.env.SUPPORTFLOW_PRIVATE_SCHEMA === '1';
      if (privateSchema) {
        await client.query('SET search_path TO supportflow,extensions');
        const current = await client.query('SELECT current_schema() AS name');
        if (current.rows[0]?.name !== 'supportflow') throw Error('Missing application schema');
      }
      await migrate(drizzle(client), {
        migrationsFolder: join(__dirname, '../migrations'),
        migrationsSchema: privateSchema ? 'supportflow_migrations' : 'drizzle',
      });
    } finally {
      client.release();
    }
    console.log('Migrations applied');
  } finally {
    await pool.end();
  }
}
run().catch(() => {
  console.error(
    'Migration failed. Check environment, PostgreSQL connectivity and extension privileges.',
  );
  process.exitCode = 1;
});
