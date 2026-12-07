import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { LoginAttemptsRepository } from './login-attempts.repository.js';
import { LoginSecurityScheduler } from './login-security.scheduler.js';
import { AuthResolver } from './graphql/auth.resolver.js';

/**
 * Auth feature: register, login, me, and the global AuthGuard.
 */
@Module({
  imports: [
    UsersModule,
    PermissionsModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: config.get('JWT_EXPIRES_IN') ?? '1d' },
      }),
    }),
  ],
  providers: [
    AuthService,
    AuthGuard,
    AuthResolver,
    LoginAttemptsRepository,
    LoginSecurityScheduler,
  ],
  // JwtModule: the face login signs its challenge tokens with the same key
  exports: [AuthGuard, AuthService, LoginAttemptsRepository, JwtModule],
})
export class AuthModule {}
