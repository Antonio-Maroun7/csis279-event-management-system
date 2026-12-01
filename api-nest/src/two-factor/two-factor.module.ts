import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AuthModule } from '../auth/auth.module.js';
import { User } from '../users/user.model.js';
import { UsersModule } from '../users/users.module.js';
import { TwoFactorResolver } from './graphql/two-factor.resolver.js';
import { TwoFactorRepository } from './two-factor.repository.js';
import { TwoFactorService } from './two-factor.service.js';

/**
 * Two-factor feature: TOTP codes from an authenticator app, backup codes,
 * and the second step of the login.
 */
@Module({
  imports: [SequelizeModule.forFeature([User]), AuthModule, UsersModule],
  providers: [TwoFactorService, TwoFactorRepository, TwoFactorResolver],
})
export class TwoFactorModule {}
