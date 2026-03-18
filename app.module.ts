import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { ChatModule } from './chat/chat.module';
import configuration from './config/configuration';

@Module({
  imports: [
    // Load .env and typed config globally
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: ['.env'],
    }),

    // Rate limiting — applied globally via APP_GUARD
    ThrottlerModule.forRootAsync({
      useFactory: () => ([{
        ttl:   parseInt(process.env.THROTTLE_TTL,   10) || 60000,
        limit: parseInt(process.env.THROTTLE_LIMIT, 10) || 60,
      }]),
    }),

    ChatModule,
  ],
  providers: [
    // Apply rate limiting to all routes
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
