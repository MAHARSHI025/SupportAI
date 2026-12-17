import { Test } from '@nestjs/testing';
import { readVercelEnvironment } from '@supportflow/config';
import request from 'supertest';
import { AppModule, configureApp } from '../src/app.module';

const input = {
  WEB_ORIGIN: 'https://example.invalid',
  JWT_SECRET: 'x'.repeat(64),
  LOG_LEVEL: 'fatal',
};

test('replica sets support multiple host and port pairs', () => {
  const uri =
    'mongodb://user:secret@one.example.org:27017,two.example.org:27017/supportflow?tls=true';
  expect(readVercelEnvironment({ ...input, MONGODB_URI: uri }).MONGODB_URI).toBe(uri);
  expect(() => readVercelEnvironment({ ...input, MONGODB_URI: 'mongodb://one:bad,two' })).toThrow(
    'MONGODB_URI',
  );
});

test('Vercel requires an HTTPS origin and signing key and never falls back to Mailpit', () => {
  expect(() => readVercelEnvironment({ ...input, JWT_SECRET: '' })).toThrow('JWT_SECRET');
  expect(() => readVercelEnvironment({ ...input, WEB_ORIGIN: 'http://localhost' })).toThrow(
    'WEB_ORIGIN',
  );
  expect(() => readVercelEnvironment({ ...input, DATABASE_URL: 'invalid' })).toThrow(
    'DATABASE_URL',
  );
  expect(readVercelEnvironment(input)).toMatchObject({
    NODE_ENV: 'production',
    SMTP_URL: '',
    MAIL_FROM: '',
  });
});

test('an unconfigured deployment serves health and fails closed on database operations', async () => {
  const env = readVercelEnvironment(input);
  const module = await Test.createTestingModule({ imports: [AppModule.register(env)] }).compile();
  const app = configureApp(module.createNestApplication({ bodyParser: false, logger: false }), env);
  await app.init();
  try {
    const client = request(app.getHttpServer());
    await client.get('/health/live').expect(200);
    const ready = await client.get('/health/ready').expect(503);
    expect(ready.body.checks).toEqual({ postgres: 'down', mongo: 'down', redis: 'down' });
    await client.get('/api/v1/auth/sessions').expect(401);
    const login = await client
      .post('/api/v1/auth/login')
      .set('Origin', env.WEB_ORIGIN)
      .set('X-SupportFlow', 'web')
      .send({ email: 'test@example.com', password: 'invalid' })
      .expect(503);
    expect(login.body.code).toBe('NOT_READY');
  } finally {
    await app.close();
  }
});
