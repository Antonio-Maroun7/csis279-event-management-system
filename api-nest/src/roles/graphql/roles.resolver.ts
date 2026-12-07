import { Args, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { RequirePermissions } from '../../permissions/require-permissions.decorator.js';
import { RoleDto } from '../dto/role.dto.js';
import { RoleRecord } from '../roles.repository.js';
import { RolesService } from '../roles.service.js';
import { RoleType } from './role.type.js';

/**
 * GraphQL operations for roles.
 */
@Resolver(() => RoleType)
export class RolesResolver {
  /**
   * Creates the RolesResolver; Nest provides the dependencies.
   * @param rolesService the RolesService (injected by Nest)
   */
  constructor(private readonly rolesService: RolesService) {}

  /**
   * @returns every role – needs roles:read
   */
  @Query(() => [RoleType], { description: 'Every role, with its permissions' })
  @RequirePermissions('roles:read')
  roles(): Promise<RoleRecord[]> {
    return this.rolesService.findAll();
  }

  /**
   * @param id the role id
   * @returns the role – needs roles:read
   */
  @Query(() => RoleType, {
    description: 'One role with its permissions (roles:read)',
  })
  @RequirePermissions('roles:read')
  role(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
  ): Promise<RoleRecord> {
    return this.rolesService.findOne(id);
  }

  /**
   * @param input name, description, isDefault, permissions
   * @returns the new role – needs roles:manage
   */
  @Mutation(() => RoleType, {
    description: 'Create a role with its permissions (roles:manage)',
  })
  @RequirePermissions('roles:manage')
  createRole(@Args('input') input: RoleDto): Promise<RoleRecord> {
    return this.rolesService.create(input);
  }

  /**
   * @param id the role id
   * @param input name, description, isDefault, permissions (replaces the old list)
   * @returns the updated role – needs roles:manage
   */
  @Mutation(() => RoleType, {
    description:
      "Change a role's name, description, default flag and permissions (roles:manage). System roles are read-only",
  })
  @RequirePermissions('roles:manage')
  updateRole(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Args('input') input: RoleDto,
  ): Promise<RoleRecord> {
    return this.rolesService.update(id, input);
  }

  /**
   * @param id the role id
   * @returns true – needs roles:manage
   */
  @Mutation(() => Boolean, {
    description:
      'Delete a role (roles:manage). System roles and roles still assigned to users cannot be deleted',
  })
  @RequirePermissions('roles:manage')
  async deleteRole(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
  ): Promise<boolean> {
    await this.rolesService.remove(id);
    return true;
  }
}
