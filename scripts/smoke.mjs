import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { once } from 'node:events';

const port = '34117';
const offline = process.argv.includes('--offline');
const unavailable = offline
  ? {
      DATABASE_URL: 'postgresql://127.0.0.1:1/test',
      MONGODB_URI: 'mongodb://127.0.0.1:1/test',
      REDIS_URL: 'redis://127.0.0.1:1',
    }
  : {};
const server = spawn(process.execPath, ['--env-file=.env', 'backend/api/dist/main.js'], {
  stdio: 'inherit',
  env: { ...process.env, ...unavailable, HOST: '127.0.0.1', PORT: port },
});
const exited = once(server, 'exit');
async function probe(path, expected) {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw new Error('Server stopped');
    const response = await fetch('http://127.0.0.1:' + port + '/health/' + path, {
      signal: AbortSignal.timeout(6000),
    }).catch(() => undefined);
    if (response?.status === expected) {
      const body = await response.json();
      const id = body.meta?.requestId ?? body.requestId;
      assert.ok(id);
      assert.equal(id, response.headers.get('x-request-id'));
      return body.data ?? body;
    }
    await wait(1000);
  }
  throw new Error('Check failed: ' + path);
}
try {
  assert.equal((await probe('live', 200)).status, 'live');
  const state = offline ? 'down' : 'up';
  assert.deepEqual((await probe('ready', offline ? 503 : 200)).checks, {
    postgres: state,
    mongo: state,
    redis: state,
  });
  assert.equal((await probe('live', 200)).status, 'live');
  console.log(offline ? 'Live with unavailable stores' : 'Live and ready');
} finally {
  server.kill('SIGTERM');
  await exited;
}

// Exercise the worker in a fresh process so a warm API connection cannot mask a startup race.
const worker = spawn(process.execPath, ['--env-file=.env', 'backend/worker/dist/main.js'], {
  env: { ...process.env, ...unavailable, LOG_LEVEL: 'info' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const workerExit = once(worker, 'exit');
const timeout = setTimeout(() => worker.kill(), 30000);
try {
  let output = '';
  for await (const chunk of worker.stdout) {
    output += chunk;
    if (output.includes('Worker context initialized') && output.endsWith('\n')) break;
  }
  const record = output.split('\n').find((line) => line.includes('Worker context initialized'));
  assert.ok(record, 'Worker did not initialize');
  assert.equal(JSON.parse(record).storesAvailable, !offline);
  console.log(offline ? 'Worker detected unavailable stores' : 'Worker connected to all stores');
} finally {
  clearTimeout(timeout);
  worker.kill();
  await workerExit;
}
