import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { UsersModule } from '../users/users.module.js';
import { ProfileResolver } from './graphql/profile.resolver.js';
import { ProfileService } from './profile.service.js';

/**
 * Profile feature: the logged-in user changes their names and password.
 */
@Module({
  imports: [AuthModule, UsersModule],
  providers: [ProfileService, ProfileResolver],
})
export class ProfileModule {}
