import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { ThrottlerModule } from '@nestjs/throttler';
import { AccountModule } from './modules/account/account.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { DatabaseModule } from './modules/database/database.module.js';
import { PostsModule } from './modules/posts/posts.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }), // loads .env
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        // Session lifetimes stay at the package defaults (7 days absolute, 1 day idle).
        session: { trustedOrigins: [config.getOrThrow<string>('API_FE_ORIGIN')] },
      }),
    }),
    // Rate limits, per client IP, only on the routes that use ThrottlerGuard
    // (login, shares, share visits); each sets its own limit with @Throttle.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 60 }]),
    DatabaseModule,
    AuthModule,
    AccountModule,
    UsersModule,
    PostsModule,
  ],
})
export class AppModule {}
