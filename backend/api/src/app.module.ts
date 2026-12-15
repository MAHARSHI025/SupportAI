import { randomUUID } from 'node:crypto';
import {
  DynamicModule,
  Module,
  NestModule,
  MiddlewareConsumer,
  ValidationPipe,
  INestApplication,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { Logger, LoggerModule } from 'nestjs-pino';
import { json } from 'express';
import type { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import { createLogger, Environment } from '@supportflow/config';
import { HealthController } from './health/health.controller';
import { HealthService } from './health/health.service';
import { Envelope, ErrorFilter } from './http';
import { IdentityModule } from './identity/identity.module';

@Module({})
export class AppModule implements NestModule {
  static register(env: Environment): DynamicModule {
    return {
      module: AppModule,
      imports: [
        IdentityModule.register(env),
        ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
        LoggerModule.forRoot({
          pinoHttp: {
            logger: createLogger('api', env.LOG_LEVEL),
            genReqId: (_req, res) => {
              const id = randomUUID();
              res.setHeader('X-Request-Id', id);
              return id;
            },
            wrapSerializers: false,
            serializers: {
              req: (req) => ({ id: req.id, method: req.method }),
              res: (res) => ({ statusCode: res.statusCode }),
              err: () => ({ message: 'Request failed' }),
            },
          },
        }),
      ],
      controllers: [HealthController],
      providers: [
        HealthService,
        { provide: APP_FILTER, useClass: ErrorFilter },
        { provide: APP_INTERCEPTOR, useClass: Envelope },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
      ],
    };
  }
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(json({ limit: '100kb' })).forRoutes('*');
  }
}
export function configureApp(app: INestApplication, env: Environment) {
  app.useLogger(app.get(Logger));
  app.use(helmet());
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.enableCors({ origin: env.WEB_ORIGIN, credentials: true, exposedHeaders: ['X-Request-Id'] });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  return app;
}
