import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { PermissionsResolver } from './graphql/permissions.resolver.js';
import { Permission } from './permission.model.js';
import { PermissionsGuard } from './permissions.guard.js';
import { PermissionsRepository } from './permissions.repository.js';

/**
 * Permissions feature: the `permissions` query and the global PermissionsGuard.
 */
@Module({
  imports: [SequelizeModule.forFeature([Permission])],
  providers: [PermissionsRepository, PermissionsGuard, PermissionsResolver],
  exports: [PermissionsRepository, PermissionsGuard],
})
export class PermissionsModule {}
