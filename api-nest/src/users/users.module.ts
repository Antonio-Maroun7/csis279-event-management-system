import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Role } from '../roles/role.model.js';
import { UserRole } from '../roles/user-role.model.js';
import { UsersLoader } from './graphql/users.loader.js';
import { UsersResolver } from './graphql/users.resolver.js';
import { User } from './user.model.js';
import { UsersRepository } from './users.repository.js';
import { UsersService } from './users.service.js';

/**
 * Users feature: admin management of accounts and their roles.
 * Exports UsersService and UsersRepository for the auth module,
 * and UsersLoader for the events module (organizer names).
 */
@Module({
  imports: [SequelizeModule.forFeature([User, Role, UserRole])],
  providers: [UsersService, UsersRepository, UsersResolver, UsersLoader],
  exports: [UsersService, UsersRepository, UsersLoader],
})
export class UsersModule {}
