import { Args, Context, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import type { AuthenticatedRequest } from '../../common/authenticated-request.js';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { RequirePermissions } from '../../permissions/require-permissions.decorator.js';
import { CreateUserDto } from '../dto/create-user.dto.js';
import { UserRolesDto } from '../dto/user-roles.dto.js';
import { UserDto } from '../dto/user.dto.js';
import { UserFilterDto } from '../dto/user-filter.dto.js';
import { UserPage, UserRecord } from '../users.repository.js';
import { UserPageType } from './user-page.type.js';
import { UsersService } from '../users.service.js';
import { UserType } from './user.type.js';

/**
 * GraphQL operations for managing users.
 */
@Resolver(() => UserType)
export class UsersResolver {
  /**
   * Creates the UsersResolver; Nest provides the dependencies.
   * @param usersService the UsersService (injected by Nest)
   */
  constructor(private readonly usersService: UsersService) {}
  /**
   * @param filter optional search, roleId, page and limit
   * @returns one page of users – needs users:read
   */
  @Query(() => UserPageType, {
    description: 'Admin users list: search, filter by role, pages',
  })
  @RequirePermissions('users:read')
  users(
    @Args('filter', { type: () => UserFilterDto, nullable: true })
    filter?: UserFilterDto,
  ): Promise<UserPage> {
    return this.usersService.findPage(filter);
  }

  /**
   * @param id the user id
   * @returns the user – needs users:read
   */
  @Query(() => UserType, {
    description: 'One user with their roles (users:read)',
  })
  @RequirePermissions('users:read')
  user(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
  ): Promise<UserRecord> {
    return this.usersService.findOne(id);
  }

  /**
   * @param input profile fields and password
   * @returns the new user (with the default role) – needs users:create
   */
  @Mutation(() => UserType, {
    description:
      'Create an account (users:create); the database gives it the default role',
  })
  @RequirePermissions('users:create')
  createUser(@Args('input') input: CreateUserDto): Promise<UserRecord> {
    return this.usersService.create(input);
  }

  /**
   * @param id the user id
   * @param input profile fields
   * @returns the updated user – needs users:update
   */
  @Mutation(() => UserType, {
    description:
      "Change a user's first name, last name and email (users:update)",
  })
  @RequirePermissions('users:update')
  updateUser(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Args('input') input: UserDto,
  ): Promise<UserRecord> {
    return this.usersService.update(id, input);
  }

  /**
   * @param id the user id
   * @param request the HTTP request (to know who is deleting)
   * @returns true – needs users:delete
   */
  @Mutation(() => Boolean, {
    description:
      'Delete an account (users:delete). Not your own; CONFLICT while the user has events or registrations',
  })
  @RequirePermissions('users:delete')
  async deleteUser(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<boolean> {
    await this.usersService.remove(id, request.userId);
    return true;
  }

  /**
   * Replaces all of the user's roles.
   * @param id the user id
   * @param input the new role ids
   * @param request the HTTP request (to know who is changing roles)
   * @returns the user with the new roles – needs roles:manage
   */
  @Mutation(() => UserType, {
    description:
      'Replace all the roles of a user (roles:manage). Not your own roles; the last admin always remains',
  })
  @RequirePermissions('roles:manage')
  updateUserRoles(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Args('input') input: UserRolesDto,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<UserRecord> {
    return this.usersService.updateRoles(id, input.roleIds, request.userId);
  }
}
