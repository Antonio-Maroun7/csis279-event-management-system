import { Args, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Public } from '../../auth/public.decorator.js';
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
  constructor(private readonly categoriesService: CategoriesService) {}

  /**
   * @param filter optional search and includeInactive
   * @returns the categories sorted by name
   */
  @Public()
  @Query(() => [CategoryType], {
    description: 'Categories sorted by name; hidden ones only on request',
  })
  categories(
    @Args('filter', { type: () => CategoryFilterDto, nullable: true })
    filter?: CategoryFilterDto,
  ): Promise<CategoryRecord[]> {
    return this.categoriesService.findAll(filter);
  }

  /**
   * @param id the category id
   * @returns the category
   */
  @Public()
  @Query(() => CategoryType)
  category(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
  ): Promise<CategoryRecord> {
    return this.categoriesService.findOne(id);
  }

  /**
   * @param input name, description, isActive
   * @returns the new category – needs categories:create
   */
  @Mutation(() => CategoryType)
  @RequirePermissions('categories:create')
  createCategory(@Args('input') input: CategoryDto): Promise<CategoryRecord> {
    return this.categoriesService.create(input);
  }

  /**
   * @param id the category id
   * @param input name, description, isActive
   * @returns the updated category – needs categories:update
   */
  @Mutation(() => CategoryType)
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
  @Mutation(() => Boolean)
  @RequirePermissions('categories:delete')
  async deleteCategory(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
  ): Promise<boolean> {
    await this.categoriesService.remove(id);
    return true;
  }
}
