import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Permission } from '../permissions/permission.model.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { RolesResolver } from './graphql/roles.resolver.js';
import { RolePermission } from './role-permission.model.js';
import { Role } from './role.model.js';
import { RolesRepository } from './roles.repository.js';
import { RolesService } from './roles.service.js';

/**
 * Roles feature: list, create, update and delete roles.
 */
@Module({
  imports: [
    SequelizeModule.forFeature([Role, Permission, RolePermission]),
    PermissionsModule,
  ],
  providers: [RolesService, RolesRepository, RolesResolver],
})
export class RolesModule {}
