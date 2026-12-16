import { DynamicModule, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PinoLogger } from 'nestjs-pino';
import { Stores } from '@supportflow/database';
import type { Environment } from '@supportflow/config';
import { Accounts } from './accounts';
import { Sessions, AccessStrategy, Access, SIGNING_KEY } from './sessions';
import { ENV, Mail, secret } from './mail';
import { AuthController } from './auth.controller';
import { WorkspaceController, PermissionGuard } from './workspace.controller';
import { WorkspaceRepository } from './workspace.repository';

@Module({})
export class IdentityModule {
  static register(env: Environment): DynamicModule {
    const key = env.JWT_SECRET ?? secret();
    return {
      module: IdentityModule,
      imports: [JwtModule.register({ secret: key })],
      providers: [
        { provide: ENV, useValue: env },
        { provide: SIGNING_KEY, useValue: key },
        {
          provide: Stores,
          inject: [PinoLogger],
          useFactory: (log: PinoLogger) =>
            new Stores(env, (store) => log.warn({ store }, 'Store connection error')),
        },
        Accounts,
        Sessions,
        Access,
        AccessStrategy,
        Mail,
        WorkspaceRepository,
        PermissionGuard,
      ],
      controllers: [AuthController, WorkspaceController],
      exports: [
        Stores,
        WorkspaceRepository,
        PermissionGuard,
        Access,
        ENV,
        JwtModule,
        AccessStrategy,
      ],
    };
  }
}
