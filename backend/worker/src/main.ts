import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { createLogger, readEnvironment } from '@supportflow/config';
import { Stores } from '@supportflow/database';

async function start() {
  const env = readEnvironment();
  const logger = createLogger('worker', env.LOG_LEVEL);
  @Module({
    providers: [
      {
        provide: Stores,
        useFactory: () =>
          new Stores(env, (store) => logger.warn({ store }, 'Store connection error')),
      },
    ],
  })
  class WorkerModule {}
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: false,
    abortOnError: false,
  });
  app.enableShutdownHooks();
  const stores = app.get(Stores);
  const checks = await Promise.allSettled([
    stores.postgres(),
    stores.mongodb(),
    stores.pingRedis(),
  ]);
  logger.info(
    { storesAvailable: checks.every((result) => result.status === 'fulfilled') },
    'Worker context initialized',
  );
}
start().catch(() => {
  console.error('Worker startup failed. Check server configuration.');
  process.exitCode = 1;
});
