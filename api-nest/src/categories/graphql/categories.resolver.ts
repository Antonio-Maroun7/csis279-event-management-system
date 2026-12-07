import { Args, Context, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Public } from '../../auth/public.decorator.js';
import type { AuthenticatedRequest } from '../../common/authenticated-request.js';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { RequirePermissions } from '../../permissions/require-permissions.decorator.js';
import { CategoriesService } from '../categories.service.js';
import { CategoryRecord } from '../categories.repository.js';
import { CategoryFilterDto } from '../dto/category-filter.dto.js';
import { CategoryDto } from '../dto/category.dto.js';
import { CategoryType } from './category.type.js';

/**
 * GraphQL operations for categories.
 * Reading is public (the events page filters by category, even for visitors);
 * changing them needs the categories:* permissions (admin).
 */
@Resolver(() => CategoryType)
export class CategoriesResolver {
  /**
   * Creates the CategoriesResolver; Nest provides the dependencies.
   * @param categoriesService the CategoriesService (injected by Nest)
   */
  constructor(private readonly categoriesService: CategoriesService) {}

  /**
   * @param request the HTTP request (userId is set when a valid token was sent)
   * @param filter optional search and includeInactive (honoured only for category managers)
   * @returns the categories sorted by name
   */
  @Public()
  @Query(() => [CategoryType], {
    description:
      'Categories sorted by name; hidden ones only for users who manage categories',
  })
  categories(
    @Context('req') request: AuthenticatedRequest,
    @Args('filter', { type: () => CategoryFilterDto, nullable: true })
    filter?: CategoryFilterDto,
  ): Promise<CategoryRecord[]> {
    return this.categoriesService.findAll(filter, request.userId);
  }

  /**
   * @param id the category id
   * @param request the HTTP request (userId is set when a valid token was sent)
   * @returns the category (a hidden one only for category managers)
   */
  @Public()
  @Query(() => CategoryType, {
    description:
      'One category (a hidden one only for users who manage categories)',
  })
  category(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<CategoryRecord> {
    return this.categoriesService.findOne(id, request.userId);
  }

  /**
   * @param input name, description, isActive
   * @returns the new category – needs categories:create
   */
  @Mutation(() => CategoryType, {
    description:
      'Create a category (categories:create). CONFLICT when the name already exists',
  })
  @RequirePermissions('categories:create')
  createCategory(@Args('input') input: CategoryDto): Promise<CategoryRecord> {
    return this.categoriesService.create(input);
  }

  /**
   * @param id the category id
   * @param input name, description, isActive
   * @returns the updated category – needs categories:update
   */
  @Mutation(() => CategoryType, {
    description:
      'Rename, describe, hide or show a category (categories:update)',
  })
  @RequirePermissions('categories:update')
  updateCategory(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Args('input') input: CategoryDto,
  ): Promise<CategoryRecord> {
    return this.categoriesService.update(id, input);
  }

  /**
   * @param id the category id
   * @returns true – needs categories:delete
   */
  @Mutation(() => Boolean, {
    description:
      'Delete a category (categories:delete). CONFLICT while events use it: hide it instead',
  })
  @RequirePermissions('categories:delete')
  async deleteCategory(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
  ): Promise<boolean> {
    await this.categoriesService.remove(id);
    return true;
  }
}
