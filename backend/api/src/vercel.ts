import 'reflect-metadata';
import type { Server } from 'node:http';
import { NestFactory } from '@nestjs/core';
import { readVercelEnvironment } from '@supportflow/config';
import { AppModule, configureApp } from './app.module';

export async function createServer(): Promise<Server> {
  const env = readVercelEnvironment();
  const app = await NestFactory.create(AppModule.register(env), {
    bodyParser: false,
    bufferLogs: true,
    abortOnError: false,
  });
  configureApp(app, env);
  await app.init();
  return app.getHttpServer();
}
