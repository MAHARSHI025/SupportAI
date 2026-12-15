import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { readEnvironment } from '@supportflow/config';
import { Stores } from '@supportflow/database';
import { AppModule, configureApp } from '../src/app.module';
import { Mail } from '../src/identity/mail';
import request from 'supertest';

jest.setTimeout(45000);
const env = readEnvironment({ ...process.env, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
const url = new URL(env.DATABASE_URL);
if (url.hostname !== '127.0.0.1' || url.pathname !== '/supportflow')
  throw Error('Use the local supportflow database');
const schema = 'test_' + randomUUID().replaceAll('-', '');
const admin = new Stores(env, () => {});
const links = new Map<string, string>();
let app: INestApplication;
let created = false;
const client = () => request(app.getHttpServer());
const headers = { Origin: env.WEB_ORIGIN, 'X-SupportFlow': 'web' };
const auth = '/api/v1/auth/',
  teams = '/api/v1/workspaces';
const password = randomUUID();
const bearer = (value: string) => ({ Authorization: 'Bearer ' + value });
const cookie = (res: request.Response) => String(res.headers['set-cookie']).split(';')[0]!;
async function signup(email: string) {
  await client()
    .post(auth + 'register')
    .send({ name: 'Sample User', email })
    .expect(201);
  const token = links.get(email);
  expect(token).toHaveLength(64);
  return client()
    .post(auth + 'verify')
    .set(headers)
    .send({ token, password })
    .expect(201);
}
beforeAll(async () => {
  await admin.transaction(async (tx) => {
    await tx.rows('CREATE SCHEMA ' + schema);
    await tx.rows('SET LOCAL search_path TO ' + schema);
    for (const file of ['0001_identity', '0002_inbox']) {
      await tx.rows(await readFile('../database/migrations/' + file + '.sql', 'utf8'));
    }
  });
  created = true;
  url.searchParams.set('options', '-c search_path=' + schema);
  const config = { ...env, DATABASE_URL: url.href };
  const fixture = await Test.createTestingModule({ imports: [AppModule.register(config)] })
    .overrideProvider(Mail)
    .useValue({
      send: async (email: string, _subject: string, _text: string, path: string) => {
        if (path.includes('#')) links.set(email, path.split('#')[1]!);
      },
    })
    .compile();
  app = configureApp(fixture.createNestApplication({ bodyParser: false, logger: false }), config);
  await app.init();
});
afterAll(async () => {
  await app?.close();
  if (created) await admin.transaction((tx) => tx.rows('DROP SCHEMA ' + schema + ' CASCADE'));
  await admin.onModuleDestroy();
});

test('links are single-use, refresh requires a trusted origin, replay invalidates the family', async () => {
  const email = 'rotation@example.test';
  const initial = await signup(email);
  expect(initial.headers['set-cookie']?.[0]).toMatch(/HttpOnly; SameSite=Strict/);
  await client()
    .post(auth + 'verify')
    .set(headers)
    .send({ token: links.get(email), password })
    .expect(400);
  await client()
    .post(auth + 'refresh')
    .set('Cookie', cookie(initial))
    .set(headers)
    .set('Origin', 'https://other.invalid')
    .expect(403);
  const refresh = () =>
    client()
      .post(auth + 'refresh')
      .set(headers)
      .set('Cookie', cookie(initial));
  const rotated = await refresh().expect(200);
  expect(cookie(initial)).not.toEqual(cookie(rotated));
  await refresh().expect(401);
  await client().get(teams).set(bearer(rotated.body.data.accessToken)).expect(401);
  await client()
    .post(auth + 'refresh')
    .set(headers)
    .set('Cookie', cookie(rotated))
    .expect(401);
});
test('separate workspaces, verified invitations, role changes and RLS on pooled connections', async () => {
  const a = (await signup('one@example.test')).body.data;
  const b = (await signup('two@example.test')).body.data;
  const owner = bearer(a.accessToken),
    other = bearer(b.accessToken);
  const create = async (name: string) =>
    (await client().post(teams).set(owner).send({ name, timezone: 'Asia/Kolkata' }).expect(201))
      .body.data.id;
  const one = await create('First'),
    two = await create('Second');
  const base = teams + '/' + one;
  await client()
    .get(base + '/team')
    .expect(401);
  await client()
    .get(base + '/team')
    .set(other)
    .expect(404);
  await client()
    .post(base + '/accept')
    .set(other)
    .expect(404);
  await client()
    .post(base + '/invitations')
    .set(owner)
    .send({ email: b.user.email, role: 'agent' })
    .expect(201);
  await client()
    .post(base + '/accept')
    .set(owner)
    .expect(404);
  const before = await client().get(teams).set(other).expect(200);
  expect(before.body.data.invitations[0].id).toBe(one);
  expect(before.body.data.workspaces).toHaveLength(0);
  await client()
    .post(base + '/accept')
    .set(other)
    .expect(201);
  await client()
    .post(base + '/accept')
    .set(other)
    .expect(404);
  await client()
    .post(base + '/invitations')
    .set(other)
    .send({ role: 'admin', email: 'x@example.test' })
    .expect(403);
  await client()
    .get(teams + '/' + two + '/team')
    .set(other)
    .expect(404);
  await client()
    .patch(base + '/members/' + b.user.id)
    .set(owner)
    .send({ role: 'manager' })
    .expect(200);
  const team = await client()
    .get(base + '/team')
    .set(other)
    .expect(200);
  expect(team.body.data.members).toHaveLength(2);
  expect(team.body.data.members[1].role).toBe('manager');
  const second = await client()
    .get(teams + '/' + two + '/team')
    .set(owner)
    .expect(200);
  expect(second.body.data.members).toHaveLength(1);
  const db = app.get(Stores);
  await db.transaction(async (tx) => {
    await tx.scope('user_id', a.user.id);
    expect(await tx.rows('SELECT * FROM business_members')).toHaveLength(2);
    await tx.scope('business_id', one);
    expect(
      await tx.rows('SELECT * FROM business_members WHERE business_id=$1', [two]),
    ).toHaveLength(0);
  });
  expect(await db.transaction((tx) => tx.rows('SELECT * FROM business_members'))).toHaveLength(0);
});
test('reset revokes sessions, invalidates old password and supports fresh login and logout', async () => {
  const email = 'recover@example.test';
  const old = (await signup(email)).body.data.accessToken;
  await client()
    .post(auth + 'forgot-password')
    .send({ email })
    .expect(201);
  const changed = randomUUID();
  await client()
    .post(auth + 'reset-password')
    .send({ token: links.get(email), password: changed })
    .expect(201);
  await client().get(teams).set(bearer(old)).expect(401);
  await client()
    .post(auth + 'login')
    .set(headers)
    .send({ email, password })
    .expect(401);
  const login = () =>
    client()
      .post(auth + 'login')
      .set(headers)
      .send({ email, password: changed })
      .expect(200);
  const first = bearer((await login()).body.data.accessToken);
  const second = bearer((await login()).body.data.accessToken);
  const devices = await client()
    .get(auth + 'sessions')
    .set(second)
    .expect(200);
  expect(devices.body.data).toHaveLength(2);
  await client()
    .post(auth + 'logout-all')
    .set(headers)
    .set(second)
    .expect(201);
  await client().get(teams).set(first).expect(401);
  await client().get(teams).set(second).expect(401);
});
