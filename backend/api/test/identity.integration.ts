import { randomUUID, randomBytes } from 'node:crypto';
import { io, type Socket } from 'socket.io-client';
import { readFile } from 'node:fs/promises';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { readEnvironment } from '@supportflow/config';
import { Stores } from '@supportflow/database';
import { AppModule, configureApp } from '../src/app.module';
import { Mail } from '../src/identity/mail';
import request from 'supertest';

import { test, before as beforeAll, after as afterAll } from 'node:test';
import { expect } from 'expect';
const env = readEnvironment({ ...process.env, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
const url = new URL(env.DATABASE_URL);
if (url.hostname !== '127.0.0.1' || url.pathname !== '/supportflow')
  throw Error('Use the local supportflow database');
const schema = 'test_' + randomUUID().replaceAll('-', '');
const mongoURL = new URL(env.MONGODB_URI);
if (mongoURL.hostname !== '127.0.0.1') throw Error('Chat tests require local MongoDB');
mongoURL.pathname = '/' + schema;
// Creating all migrations in one cold schema can exceed the API request timeout.
const admin = new Stores(env, () => {}, 30000);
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
  const config = { ...env, DATABASE_URL: url.href, MONGODB_URI: mongoURL.href };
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
  try {
    if (app) {
      const db = await app.get(Stores).chatDb();
      if (db.databaseName === schema) await db.dropDatabase();
    }
  } finally {
    await app?.close();
    if (created) await admin.transaction((tx) => tx.rows('DROP SCHEMA ' + schema + ' CASCADE'));
    await admin.onModuleDestroy();
  }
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
test('support desk enforces routing, isolation, tenant numbering, revisions and history', async () => {
  const primary = (await signup('desk@example.test')).body.data;
  const teammate = (await signup('rep@example.test')).body.data;
  const owner = bearer(primary.accessToken),
    agent = bearer(teammate.accessToken);
  const create = async (name: string) =>
    (await client().post(teams).set(owner).send({ name, timezone: 'UTC' }).expect(201)).body.data
      .id;
  const a = await create('Support');
  const b = await create('Other');
  const base = teams + '/' + a;
  const other = teams + '/' + b;
  const get = async (path: string) =>
    (
      await client()
        .get(base + path)
        .set(owner)
        .expect(200)
    ).body.data;
  const post = async (path: string, body: object) =>
    (
      await client()
        .post(base + path)
        .set(owner)
        .send(body)
        .expect(201)
    ).body.data;
  const put = (path: string, body: object) =>
    client()
      .put(base + path)
      .set(owner)
      .send(body);
  await client()
    .get(base + '/tickets')
    .set(agent)
    .expect(404);
  await post('/invitations', { email: teammate.user.email, role: 'agent' });
  await client()
    .post(base + '/accept')
    .set(agent)
    .expect(201);
  const defaults = (await get('/support')).settings;
  const policy = (await get('/automation')).policy;
  expect(policy.strategy).toBe('manual');
  await client()
    .put(base + '/automation')
    .set(agent)
    .send(policy)
    .expect(403);
  await put('/automation', { ...policy, unsafe: 'no' }).expect(400);
  await put('/automation', {
    ...policy,
    agents: [{ id: randomUUID(), capacity: 2, enabled: true, skills: [], shift: '' }],
  }).expect(400);
  await put('/automation', { ...policy, strategy: 'least_busy' }).expect(200);
  await put('/automation', policy).expect(409);
  expect((await get('/automation')).policy.version).toBe(1);
  await client()
    .put(base + '/notifications/preferences')
    .set(agent)
    .send({ inApp: false, email: true })
    .expect(200);
  const ownFeed = (
    await client()
      .post(base + '/notifications/sync')
      .set(agent)
      .send({})
      .expect(201)
  ).body.data;
  expect(ownFeed.email).toBe(true);
  expect((await post('/notifications/sync', {})).email).toBe(false);
  await client()
    .put(base + '/settings')
    .set(agent)
    .send(defaults)
    .expect(403);
  const settings = {
    ...defaults,
    prefix: 'HELP',
    timezone: 'Asia/Kolkata',
    holidays: ['2027-01-01'],
  };
  await put('/settings', settings).expect(200);
  await put('/settings', defaults).expect(409);
  expect((await get('/support')).settings).toEqual({ ...settings, version: 1 });
  const entry = { name: 'Billing', version: 0, active: true };
  await client()
    .post(base + '/departments')
    .set(agent)
    .send({ ...entry, members: [] })
    .expect(403);
  const departmentId = (await post('/departments', { ...entry, members: [teammate.user.id] })).id;
  const categoryId = (await post('/categories', entry)).id;
  const field = await post('/fields', {
    ...entry,
    target: 'ticket',
    required: true,
    kind: 'number',
  });
  const person = {
    name: 'Casey',
    email: 'Casey@example.test',
    version: 0,
    active: true,
    phone: '',
    country: 'IN',
    company: 'Studio',
    tags: ['trial'],
    notes: '',
    fields: {},
  };
  const customer = await post('/customers', person);
  await client()
    .post(base + '/customers')
    .set(owner)
    .send({ ...person, email: person.email.toLowerCase() })
    .expect(409);
  expect((await get('/customers?q=trial')).items[0].id).toBe(customer.id);
  await put('/customers/' + customer.id, { ...person, version: 1 }).expect(200);
  await put('/customers/' + customer.id, { ...person, version: 1 }).expect(409);
  const draft = {
    customerId: customer.id,
    departmentId,
    categoryId,
    agentId: null,
    version: 0,
    subject: 'Refund',
    description: 'Duplicate charge',
    source: 'manual',
    priority: 'high',
    status: 'open',
    note: '',
    tags: [],
    fields: { [field.id]: 3 },
  };
  for (const patch of [
    { fields: {} },
    { fields: { [field.id]: 'bad' } },
    { agentId: primary.user.id, status: 'assigned' },
    { businessId: b },
  ]) {
    await client()
      .post(base + '/tickets')
      .set(owner)
      .send({ ...draft, ...patch })
      .expect(400);
  }
  const foreign = { ...draft, fields: {}, departmentId: null, categoryId: null };
  await client()
    .post(other + '/tickets')
    .set(owner)
    .send(foreign)
    .expect(400);
  const local = (
    await client()
      .post(other + '/customers')
      .set(owner)
      .send(person)
      .expect(201)
  ).body.data;
  await client()
    .post(other + '/tickets')
    .set(owner)
    .send({ ...foreign, customerId: local.id, categoryId })
    .expect(400);
  await client()
    .post(other + '/tickets')
    .set(owner)
    .send({ ...foreign, customerId: local.id })
    .expect(201);
  const second = await post('/customers', { ...person, email: 'second@example.test' });
  const created = await Promise.all(
    Array.from({ length: 6 }, (_, i) =>
      post('/tickets', { ...draft, customerId: i % 2 ? second.id : customer.id }),
    ),
  );
  const list = await get('/tickets?priority=high&q=refund');
  expect(list.items.map((t: { number: string }) => t.number).sort()).toEqual([
    'HELP-00001',
    'HELP-00002',
    'HELP-00003',
    'HELP-00004',
    'HELP-00005',
    'HELP-00006',
  ]);
  expect((await get('/tickets?customerId=' + customer.id)).items).toHaveLength(3);
  const path = '/tickets/' + created[0].id;
  const secondPath = '/tickets/' + created[1].id;
  expect((await get(secondPath + '/sla')).cycle).toBe(1);
  await post(secondPath + '/responded', {});
  expect((await get(secondPath + '/sla')).firstAt).toBeTruthy();
  await client()
    .get(other + secondPath + '/sla')
    .set(owner)
    .expect(200)
    .expect((res) => expect(res.body.data).toBeNull());
  await client()
    .get(other + path)
    .set(owner)
    .expect(404);
  await put(path, { ...draft, version: 1, status: 'closed' }).expect(400);
  const edit = { ...draft, version: 1, status: 'assigned', agentId: teammate.user.id };
  const results = await Promise.all([put(path, edit), put(path, edit)]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  let version = 2;
  for (const status of [
    'in_progress',
    'waiting_internal',
    'waiting_customer',
    'resolved',
    'closed',
    'reopened',
  ]) {
    await client()
      .put(base + path)
      .set(agent)
      .send({ ...edit, version: version++, status, note: 'Internal ' + status })
      .expect(200);
    const detail = await get(path);
    expect(detail.status).toBe(status);
    expect(Boolean(detail.resolvedAt)).toBe(['resolved', 'closed'].includes(status));
  }
  const history = await get(path + '/activity');
  expect((await get(path + '/sla')).cycle).toBe(2);
  expect(history.items).toHaveLength(version);
  expect(history.items[0].note).toBe('Internal reopened');
  const db = app.get(Stores);
  await db.transaction(async (tx) => {
    expect(await tx.rows('SELECT * FROM tickets')).toHaveLength(0);
    await tx.scope('business_id', a);
    expect(await tx.rows('SELECT * FROM tickets WHERE business_id=$1', [b])).toHaveLength(0);
    expect(
      await tx.rows(
        'SELECT * FROM audit_logs JOIN outbox_events USING (business_id,id) WHERE resource_id=$1',
        [created[0].id],
      ),
    ).toHaveLength(version);
  });
});
test(
  'live support isolates visitors, persists before ack, recovers missed messages and restricts files',
  { timeout: 90000 },
  async () => {
    const account = (await signup('chat-owner@example.test')).body.data;
    const owner = bearer(account.accessToken);
    const business = (
      await client().post(teams).set(owner).send({ name: 'Chat Desk', timezone: 'UTC' }).expect(201)
    ).body.data.id;
    const widget = teams + '/' + business + '/widget';
    const defaults = (await client().get(widget).set(owner).expect(200)).body.data;
    const config = { ...defaults, enabled: true };
    delete config.key;
    const saved = (await client().put(widget).set(owner).send(config).expect(200)).body.data;
    const start = (origin: string, resume = randomBytes(32).toString('hex')) =>
      client()
        .post('/api/v1/widgets/' + saved.key + '/session')
        .set(headers)
        .send({ origin, resume });
    await start('https://untrusted.invalid').expect(403);
    const resume = randomBytes(32).toString('hex');
    const visitor = (await start(env.WEB_ORIGIN, resume).expect(201)).body.data;
    const other = (await start(env.WEB_ORIGIN).expect(201)).body.data;
    const id = visitor.conversation;
    await app.listen(0, '127.0.0.1');
    const endpoint = await app.getUrl();
    const sockets: Socket[] = [];
    const connect = (auth: object, origin = env.WEB_ORIGIN) =>
      new Promise<Socket>((resolve, reject) => {
        const socket = io(endpoint, {
          auth,
          transports: ['websocket'],
          extraHeaders: { Origin: origin },
          reconnection: false,
          forceNew: true,
          timeout: 6000,
        });
        sockets.push(socket);
        socket.once('connect', () => resolve(socket));
        socket.once('connect_error', reject);
      });
    const call = (socket: Socket, op: string, fields: object = {}) =>
      socket.timeout(10000).emitWithAck('chat', { op, id, ...fields });
    try {
      const staff = { token: account.accessToken, business };
      await expect(connect(staff, 'https://invalid.test')).rejects.toThrow();
      await expect(connect({ ...staff, business: randomUUID() })).rejects.toThrow();
      const agent = await connect(staff);
      const guest = await connect({ visitor: true, token: visitor.token });
      const stranger = await connect({ visitor: true, token: other.token });
      expect((await call(stranger, 'history')).ok).toBe(false);
      expect((await call(guest, 'list')).ok).toBe(false);
      const payload = {
        clientId: randomUUID(),
        body: 'Hello',
        contact: { name: 'Casey', email: 'casey@example.test' },
      };
      const deliveries = await Promise.all([
        call(guest, 'send', payload),
        call(guest, 'send', payload),
      ]);
      expect(deliveries).toEqual([
        { ok: true, data: { seq: 1 } },
        { ok: true, data: { seq: 1 } },
      ]);
      const inbox = await call(agent, 'list', { search: 'Casey' });
      expect(inbox.data.items[0]).toMatchObject({ id, preview: 'Hello', unread: 1 });
      expect((await call(agent, 'history')).data).toMatchObject({ online: true, unread: 1 });
      await call(agent, 'read', { seq: 1 });
      expect((await call(guest, 'history')).data.read).toBe(1);
      const file = { name: 'notes.txt', bytes: Buffer.from('private') };
      expect(
        (await call(guest, 'send', { ...payload, clientId: randomUUID(), internal: true })).ok,
      ).toBe(false);
      expect(
        (
          await call(guest, 'send', {
            ...payload,
            clientId: randomUUID(),
            file: { ...file, name: 'fake.png' },
          })
        ).ok,
      ).toBe(false);
      expect(
        (
          await call(agent, 'send', {
            clientId: randomUUID(),
            body: 'secret',
            internal: true,
            file,
          })
        ).ok,
      ).toBe(true);
      expect((await call(guest, 'download', { seq: 2 })).ok).toBe(false);
      expect((await call(guest, 'send', { ...payload, clientId: randomUUID(), reply: 2 })).ok).toBe(
        false,
      );
      guest.disconnect();
      expect(
        (
          await call(agent, 'send', {
            clientId: randomUUID(),
            body: 'Welcome',
            reply: 1,
            file: { name: 'info.txt', bytes: Buffer.from('read me') },
          })
        ).ok,
      ).toBe(true);
      const resumed = (await start(env.WEB_ORIGIN, resume).expect(201)).body.data;
      expect(resumed.conversation).toBe(id);
      const back = await connect({ visitor: true, token: resumed.token });
      const history = (await call(back, 'history')).data;
      expect(history.messages.map((m: { body: string }) => m.body)).toEqual(['Hello', 'Welcome']);
      expect(history.messages[1].reply.body).toBe('Hello');
      expect((await call(back, 'download', { seq: 3 })).data.bytes.toString()).toBe('read me');
      expect((await call(stranger, 'download', { seq: 3 })).ok).toBe(false);
      const desk = teams + '/' + business;
      const contact = (
        await client()
          .post(desk + '/customers')
          .set(owner)
          .send({
            name: 'Customer',
            version: 0,
            active: true,
            email: 'chat-contact@example.test',
            phone: '',
            company: '',
            country: '',
            tags: [],
            notes: '',
            fields: {},
          })
          .expect(201)
      ).body.data;
      const linked = (
        await client()
          .post(desk + '/tickets')
          .set(owner)
          .send({
            version: 0,
            customerId: contact.id,
            subject: 'Chat',
            description: 'Question',
            agentId: null,
            departmentId: null,
            categoryId: null,
            priority: 'medium',
            source: 'live_chat',
            status: 'open',
            fields: {},
            tags: [],
            note: '',
          })
          .expect(201)
      ).body.data;
      const clock = async () =>
        (
          await client()
            .get(desk + '/tickets/' + linked.id + '/sla')
            .set(owner)
            .expect(200)
        ).body.data;
      const changes = {
        version: 1,
        agentId: account.user.id,
        departmentId: null,
        ticketId: linked.id,
        tags: ['urgent'],
        closed: true,
      };
      expect((await call(agent, 'manage', changes)).ok).toBe(true);
      expect((await call(agent, 'manage', changes)).ok).toBe(false);
      expect((await call(back, 'send', { ...payload, clientId: randomUUID() })).ok).toBe(false);
      expect((await call(back, 'rate', { rating: 5 })).ok).toBe(true);
      expect((await call(agent, 'manage', { ...changes, version: 2, closed: false })).ok).toBe(
        true,
      );
      expect(
        (
          await call(agent, 'send', {
            clientId: randomUUID(),
            body: 'Private update',
            internal: true,
          })
        ).ok,
      ).toBe(true);
      expect((await clock()).firstAt).toBeNull();
      const reply = { clientId: randomUUID(), body: 'Customer reply' };
      expect((await call(agent, 'send', reply)).ok).toBe(true);
      const timestamp = (await clock()).firstAt;
      expect(timestamp).toBeTruthy();
      expect((await call(agent, 'send', reply)).ok).toBe(true);
      expect((await clock()).firstAt).toBe(timestamp);
      await client()
        .put(widget)
        .set(owner)
        .send({ ...config, enabled: false, version: 1 })
        .expect(200);
      expect((await call(back, 'history')).ok).toBe(false);
    } finally {
      sockets.forEach((s) => s.disconnect());
    }
  },
);
