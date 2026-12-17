import { Module, type DynamicModule } from '@nestjs/common';
import type { Environment } from '@supportflow/config';
import { IdentityModule } from '../identity/identity.module';
import { SupportController } from './support.controller';
import { AutomationController } from '../automation/automation.controller';

@Module({})
export class SupportModule {
  static register(env: Environment): DynamicModule {
    return {
      module: SupportModule,
      imports: [IdentityModule.register(env)],
      exports: [IdentityModule],
      controllers: [SupportController, AutomationController],
    };
  }
}
