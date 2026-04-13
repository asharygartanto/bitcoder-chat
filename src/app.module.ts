import { Module, MiddlewareConsumer, RequestMethod } from '@nestjs/common';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { ChatModule } from './chat/chat.module';
import { AiModule } from './ai/ai.module';
import { UsageModule } from './usage/usage.module';
import { SearchModule } from './search/search.module';
import { IpMiddleware } from './common/ip.middleware';
import { GuestLimitMiddleware } from './common/guest-limit.middleware';

@Module({
  imports: [
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'public'),
      exclude: ['/api/{*path}'],
    }),
    PrismaModule,
    SearchModule,
    AuthModule,
    ChatModule,
    AiModule,
    UsageModule,
  ],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(IpMiddleware)
      .forRoutes('*')
      .apply(GuestLimitMiddleware)
      .forRoutes({ path: 'api/ai/guest/stream', method: RequestMethod.POST }, { path: 'api/ai/guest/complete', method: RequestMethod.POST });
  }
}
