import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { readEnvironment } from '@supportflow/config';
import { AppModule, configureApp } from './app.module';

async function bootstrap() {
  const env = readEnvironment();
  const app = configureApp(
    await NestFactory.create(AppModule.register(env), {
      bodyParser: false,
      bufferLogs: true,
      abortOnError: false,
    }),
    env,
  );
  if (env.NODE_ENV !== 'production') {
    const spec = new DocumentBuilder().setTitle('SupportFlow AI').setVersion('1').build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, spec));
  }
  app.enableShutdownHooks();
  await app.listen(env.PORT, env.HOST);
}
bootstrap().catch((error: unknown) => {
  const message =
    error instanceof Error && error.message.startsWith('Invalid environment fields:')
      ? error.message
      : 'API startup failed. Check configuration and port.';
  console.error(message);
  process.exit(1);
});
