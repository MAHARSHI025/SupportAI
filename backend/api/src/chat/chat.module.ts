import { Module, type DynamicModule } from '@nestjs/common';
import type { Environment } from '@supportflow/config';
import { SupportModule } from '../support/support.module';
import { ChatGateway } from './chat.gateway';
import { WidgetController, Visitors } from './widget';
import { ChatStore } from './chat.store';
@Module({})
export class ChatModule {
  static register(env: Environment): DynamicModule {
    return {
      module: ChatModule,
      imports: [SupportModule.register(env)],
      exports: [SupportModule],
      controllers: [WidgetController],
      providers: [Visitors, ChatStore, ChatGateway],
    };
  }
}
