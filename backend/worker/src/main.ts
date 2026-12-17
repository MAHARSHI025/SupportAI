import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { createLogger, readEnvironment } from '@supportflow/config';
import { Stores } from '@supportflow/database';
import { Dispatcher } from './queue';

async function start() {
  const env = readEnvironment();
  const logger = createLogger('worker', env.LOG_LEVEL);
  @Module({
    providers: [
      {
        provide: Stores,
        useFactory: () =>
          new (class extends Stores {
            override async onModuleDestroy() {
              try {
                await dispatcher.close();
              } finally {
                await super.onModuleDestroy();
              }
            }
          })(env, (store) => logger.warn({ store }, 'Store connection error')),
      },
    ],
  })
  class WorkerModule {}
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: false,
    abortOnError: false,
  });
  const stores = app.get(Stores);
  const checks = await Promise.allSettled([
    stores.postgres(),
    stores.mongodb(),
    stores.pingRedis(),
  ]);
  const dispatcher = new Dispatcher(stores, env, () =>
    logger.warn('Automation queue temporarily unavailable'),
  );
  dispatcher.start();
  app.enableShutdownHooks();
  logger.info(
    { storesAvailable: checks.every((result) => result.status === 'fulfilled') },
    'Worker context initialized',
  );
}
start().catch(() => {
  console.error('Worker startup failed. Check server configuration.');
  process.exitCode = 1;
});
