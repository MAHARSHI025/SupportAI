import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { join } from 'node:path';
import { readEnvironment } from '@supportflow/config';

async function run() {
  const env = readEnvironment();
  const pool = new Pool({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 5000 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: join(__dirname, '../migrations') });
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
