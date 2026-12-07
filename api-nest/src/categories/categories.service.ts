import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UniqueConstraintError } from 'sequelize';
import { isStillReferenced } from '../common/foreign-key.js';
import { PermissionsRepository } from '../permissions/permissions.repository.js';
import {
  CategoriesRepository,
  CategoryRecord,
} from './categories.repository.js';
import { CategoryFilterDto } from './dto/category-filter.dto.js';
import { CategoryDto } from './dto/category.dto.js';

/**
 * @param error what the repository threw
 * @param name the name that was sent
 * @returns a clear CONFLICT error for a duplicate name, otherwise the error unchanged
 */
const toConflict = (error: unknown, name: string) =>
  error instanceof UniqueConstraintError
    ? new ConflictException(`A category named "${name}" already exists`)
    : error;

/** Permissions that allow seeing hidden (inactive) categories. */
const MANAGE_CODES = [
  'categories:create',
  'categories:update',
  'categories:delete',
];

/**
 * Business rules for categories.
 */
@Injectable()
export class CategoriesService {
  /**
   * Creates the CategoriesService; Nest provides the dependencies.
   * @param categoriesRepository the CategoriesRepository (injected by Nest)
   * @param permissionsRepository the PermissionsRepository (injected by Nest)
   */
  constructor(
    private readonly categoriesRepository: CategoriesRepository,
    private readonly permissionsRepository: PermissionsRepository,
  ) {}

  /**
   * Hidden categories (and their eventCount, which includes drafts) are for
   * the people who manage categories only; the query itself is public.
   * @param userId the logged-in user, when there is one
   * @returns true when the user has a categories:* permission
   */
  private async canSeeHidden(userId?: number): Promise<boolean> {
    if (!userId) return false;
    const codes = await this.permissionsRepository.findCodesByUserId(userId);
    return codes.some((code) => MANAGE_CODES.includes(code));
  }

  /**
   * @param filter optional search and includeInactive
   * @param userId the logged-in user, when there is one (includeInactive is ignored for others)
   * @returns the categories sorted by name
   */
  async findAll(
    filter?: CategoryFilterDto | null,
    userId?: number,
  ): Promise<CategoryRecord[]> {
    const includeInactive =
      (filter?.includeInactive ?? false) && (await this.canSeeHidden(userId));
    return this.categoriesRepository.findAll({
      search: filter?.search ?? null,
      includeInactive,
    });
  }

  /**
   * @param id the category id
   * @param userId the logged-in user, when there is one
   * @returns the category
   * @throws NotFoundException when it doesn't exist, or is hidden and the user can't manage categories
   */
  async findOne(id: number, userId?: number): Promise<CategoryRecord> {
    const category = await this.categoriesRepository.findById(id);
    if (!category || (!category.isActive && !(await this.canSeeHidden(userId))))
      throw new NotFoundException('Category not found');
    return category;
  }

  /**
   * @param category name, description, isActive
   * @returns the new category
   * @throws ConflictException when the name is taken (ignoring case and extra spaces)
   */
  async create(category: CategoryDto): Promise<CategoryRecord> {
    try {
      return await this.categoriesRepository.create(category);
    } catch (error) {
      throw toConflict(error, category.name);
    }
  }

  /**
   * @param id the category id
   * @param category name, description, isActive
   * @returns the updated category
   * @throws NotFoundException / ConflictException
   */
  async update(id: number, category: CategoryDto): Promise<CategoryRecord> {
    let updated: CategoryRecord | undefined;
    try {
      updated = await this.categoriesRepository.update(id, category);
    } catch (error) {
      throw toConflict(error, category.name);
    }
    if (!updated) throw new NotFoundException('Category not found');
    return updated;
  }

  /**
   * @param id the category id
   * @throws NotFoundException / ConflictException when events still use it
   */
  async remove(id: number): Promise<void> {
    let deleted: boolean;
    try {
      deleted = await this.categoriesRepository.remove(id);
    } catch (error) {
      if (isStillReferenced(error)) {
        throw new ConflictException(
          'This category is used by events and cannot be deleted. Hide it instead (isActive: false)',
        );
      }
      throw error;
    }
    if (!deleted) throw new NotFoundException('Category not found');
  }
}
