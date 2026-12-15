import { readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
const template = (await readFile('.env.example', 'utf8')).replace(
  '__GENERATE__',
  randomBytes(48).toString('hex'),
);
await writeFile('.env', template, { flag: 'wx', mode: 0o600 });
console.log('Created .env. Set DATABASE_URL, MONGODB_URI and REDIS_URL to match your services.');
