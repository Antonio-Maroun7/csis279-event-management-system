import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ForeignKeyConstraintError, UniqueConstraintError } from 'sequelize';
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

/**
 * Business rules for categories.
 */
@Injectable()
export class CategoriesService {
  constructor(private readonly categoriesRepository: CategoriesRepository) {}

  /**
   * @param filter optional search and includeInactive
   * @returns the categories sorted by name
   */
  findAll(filter?: CategoryFilterDto | null): Promise<CategoryRecord[]> {
    return this.categoriesRepository.findAll({
      search: filter?.search ?? null,
      includeInactive: filter?.includeInactive ?? false,
    });
  }

  /**
   * @param id the category id
   * @returns the category
   * @throws NotFoundException when it doesn't exist
   */
  async findOne(id: number): Promise<CategoryRecord> {
    const category = await this.categoriesRepository.findById(id);
    if (!category) throw new NotFoundException('Category not found');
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
      if (error instanceof ForeignKeyConstraintError) {
        throw new ConflictException(
          'This category is used by events and cannot be deleted. Hide it instead (isActive: false)',
        );
      }
      throw error;
    }
    if (!deleted) throw new NotFoundException('Category not found');
  }
}
