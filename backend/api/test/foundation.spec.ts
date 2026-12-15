import { Body, Controller, INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsString } from 'class-validator';
import { readEnvironment } from '@supportflow/config';
import { Stores } from '@supportflow/database';
import request from 'supertest';
import { AppModule, configureApp } from '../src/app.module';

const input = {
  WEB_ORIGIN: 'http://localhost:5173',
  DATABASE_URL: 'postgresql://localhost/test',
  MONGODB_URI: 'mongodb://localhost/test',
  REDIS_URL: 'redis://localhost',
  NODE_ENV: 'test',
  LOG_LEVEL: 'fatal',
};
const env = readEnvironment(input);
test('rejects bad settings without exposing their values', () => {
  expect(() => readEnvironment({ ...input, PORT: '0', DATABASE_URL: 'private' })).toThrow(
    /^Invalid environment fields: PORT, DATABASE_URL$/,
  );
  expect(() => readEnvironment({ ...input, NODE_ENV: 'production' })).toThrow('HTTPS');
});
class Payload {
  @IsString() name!: string;
}
@Controller('probe')
class TestController {
  @Post() run(@Body() body: Payload) {
    if (body.name === 'throw') throw new Error('private');
    return body;
  }
}
describe('API foundation', () => {
  let app: INestApplication;
  const stores = {
    postgres: jest.fn(async () => {}),
    mongodb: jest.fn(async () => {}),
    pingRedis: jest.fn(async () => {}),
    onModuleDestroy: jest.fn(),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule.register(env)],
      controllers: [TestController],
    })
      .overrideProvider(Stores)
      .useValue(stores)
      .compile();
    app = configureApp(module.createNestApplication({ bodyParser: false, logger: false }), env);
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    expect(stores.onModuleDestroy).toHaveBeenCalled();
  });
  test('liveness is independent of stores and uses a generated ID', async () => {
    const result = await request(app.getHttpServer())
      .get('/health/live')
      .set('X-Request-Id', 'untrusted')
      .expect(200);
    expect(result.body.data.status).toBe('live');
    expect(result.headers['x-request-id']).toMatch(/^[a-f0-9-]{36}$/);
    expect(result.body.meta.requestId).toBe(result.headers['x-request-id']);
    expect(stores.postgres).not.toHaveBeenCalled();
  });
  test('readiness reports sanitized failures and recovers', async () => {
    stores.mongodb.mockRejectedValueOnce(new Error('private'));
    const result = await request(app.getHttpServer()).get('/health/ready').expect(503);
    expect(result.body).toMatchObject({
      success: false,
      code: 'NOT_READY',
      checks: { postgres: 'up', mongo: 'down', redis: 'up' },
    });
    expect(result.text).not.toContain('private');
    const recovered = await request(app.getHttpServer()).get('/health/ready').expect(200);
    expect(recovered.body.data.checks.mongo).toBe('up');
  });
  test('does not echo private exception messages', async () => {
    const response = await request(app.getHttpServer())
      .post('/probe')
      .send({ name: 'throw' })
      .expect(500);
    expect(response.body.code).toBe('INTERNAL_ERROR');
    expect(response.text).not.toContain('private');
  });
  test('rejects extra properties', async () => {
    const response = await request(app.getHttpServer())
      .post('/probe')
      .send({ name: 'example', admin: true })
      .expect(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });
  test('does not reflect unknown routes or foreign origins', async () => {
    const result = await request(app.getHttpServer())
      .get('/private')
      .set('Origin', 'https://other.invalid')
      .expect(404);
    expect(result.body.code).toBe('NOT_FOUND');
    expect(result.body.requestId).toBe(result.headers['x-request-id']);
    expect(result.text).not.toContain('private');
    expect(result.headers['access-control-allow-origin']).not.toBe('https://other.invalid');
  });
});
