import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import mongoose from 'mongoose';
import Redis from 'ioredis';

// Keep write probes restricted to local development services.
function localUrl(name) {
  const value = process.env[name];
  const url = new URL(value);
  assert.equal(url.hostname, '127.0.0.1', name + ' must point to 127.0.0.1');
  return value;
}

const id = randomUUID();
async function postgres() {
  const client = new Client({
    connectionString: localUrl('DATABASE_URL'),
    connectionTimeoutMillis: 5000,
    query_timeout: 5000,
  });
  try {
    await client.connect();
    await client.query('BEGIN');
    await client.query('CREATE TEMP TABLE probe (id uuid, embedding vector(3)) ON COMMIT DROP');
    await client.query('INSERT INTO probe VALUES ($1, $2)', [id, '[1,2,3]']);
    const result = await client.query(
      'SELECT embedding <-> $1 AS distance FROM probe WHERE id = $2',
      ['[1,2,5]', id],
    );
    assert.equal(result.rows[0]?.distance, 2);
    await client.query('ROLLBACK');
  } finally {
    await client.end();
  }
}

async function mongo() {
  const connection = await mongoose
    .createConnection(localUrl('MONGODB_URI'), {
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 5000,
      directConnection: true,
    })
    .asPromise();
  try {
    assert.equal(connection.db.databaseName, 'supportflow');
    const collection = await connection.db.createCollection('probe_' + id);
    try {
      const { insertedId } = await collection.insertOne({ value: id });
      const doc = await collection.findOne({ _id: insertedId });
      assert.equal(doc?.value, id);
    } finally {
      await collection.drop();
    }
  } finally {
    await connection.close();
  }
}

async function redis() {
  const client = new Redis(localUrl('REDIS_URL'), {
    lazyConnect: true,
    retryStrategy: () => null,
    connectTimeout: 5000,
    commandTimeout: 5000,
  });
  const key = 'supportflow:development:probe:' + id;
  try {
    await client.connect();
    assert.equal(await client.set(key, id, 'EX', 30, 'NX'), 'OK');
    assert.equal(await client.get(key), id);
    assert.ok((await client.ttl(key)) > 0);
    assert.equal(await client.del(key), 1);
  } finally {
    client.disconnect();
  }
}

for (const [name, check] of Object.entries({ postgres, mongo, redis })) {
  try {
    await check();
    console.log(name, 'read/write check passed');
  } catch (error) {
    console.error(name, 'check failed', error.code ?? error.name);
    process.exitCode = 1;
  }
}
