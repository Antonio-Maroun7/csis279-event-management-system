import { Query, Resolver } from '@nestjs/graphql';
import {
  PermissionsRepository,
  PermissionRecord,
} from '../permissions.repository.js';
import { RequirePermissions } from '../require-permissions.decorator.js';
import { PermissionType } from './permission.type.js';

/**
 * Read-only: permissions are added by migrations, together with the code that checks them.
 */
@Resolver(() => PermissionType)
export class PermissionsResolver {
  /**
   * Creates the PermissionsResolver; Nest provides the dependencies.
   * @param permissionsRepository reads the permissions table
   */
  constructor(private readonly permissionsRepository: PermissionsRepository) {}

  /**
   * `query { permissions { id code description } }` – needs roles:read.
   * @returns every permission, sorted by code
   */
  @Query(() => [PermissionType], {
    description: 'Every permission a role can be given',
  })
  @RequirePermissions('roles:read')
  permissions(): Promise<PermissionRecord[]> {
    return this.permissionsRepository.findAll();
  }
}
