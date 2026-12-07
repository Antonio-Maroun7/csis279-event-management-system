import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, WhereOptions, literal } from 'sequelize';
import { Category } from './category.model.js';
import { CategoryDto } from './dto/category.dto.js';

/** A category as the API returns it. */
export interface CategoryRecord {
  id: number;
  name: string;
  description: string | null;
  isActive: boolean;
  eventCount: number;
  createdAt: Date;
  updatedAt: Date;
}

/** What the categories list can be filtered by. */
export interface CategoryFilter {
  search: string | null;
  includeInactive: boolean;
}

// every category comes with the number of events that use it
const withEventCount = {
  attributes: {
    include: [
      [
        literal(
          '(SELECT count(*)::int FROM events WHERE events.category_id = "Category"."id")',
        ),
        'eventCount',
      ],
    ],
  } as never,
};

/**
 * @param category the validated input
 * @returns the columns to write
 */
const toRow = (category: CategoryDto) => ({
  name: category.name,
  description: category.description ?? null,
  isActive: category.isActive ?? true,
});

/**
 * Database access for categories.
 */
@Injectable()
export class CategoriesRepository {
  /**
   * Creates the CategoriesRepository; Nest provides the dependencies.
   * @param categoryModel the typeof Category (injected by Nest)
   */
  constructor(
    @InjectModel(Category) private readonly categoryModel: typeof Category,
  ) {}

  /**
   * @param filter search text, and whether hidden categories are included
   * @returns the categories sorted by name, each with its event count
   */
  async findAll(filter: CategoryFilter): Promise<CategoryRecord[]> {
    const conditions: WhereOptions[] = [];
    if (filter.search) {
      // % and _ typed by the user are searched as text, not as wildcards
      conditions.push({
        name: { [Op.iLike]: `%${filter.search.replace(/[\\%_]/g, '\\$&')}%` },
      });
    }
    if (!filter.includeInactive) conditions.push({ isActive: true });

    const categories = await this.categoryModel.findAll({
      ...withEventCount,
      where: { [Op.and]: conditions },
      order: [['name', 'ASC']],
    });
    return categories.map((category) => category.get({ plain: true }));
  }

  /**
   * @param id the category id
   * @returns the category, or undefined
   */
  async findById(id: number): Promise<CategoryRecord | undefined> {
    const category = await this.categoryModel.findOne({
      ...withEventCount,
      where: { id },
    });
    return category?.get({ plain: true });
  }

  /**
   * For CategoriesLoader: many categories in one query.
   * @param ids category ids
   * @returns the categories found (in any order)
   */
  async findByIds(ids: number[]): Promise<CategoryRecord[]> {
    const categories = await this.categoryModel.findAll({
      ...withEventCount,
      where: { id: { [Op.in]: ids } },
    });
    return categories.map((category) => category.get({ plain: true }));
  }

  /**
   * @param category the validated input (the database cleans the name)
   * @returns the new category
   * @throws UniqueConstraintError when the name is taken
   */
  async create(category: CategoryDto): Promise<CategoryRecord> {
    const created = await this.categoryModel.create(toRow(category));
    return (await this.findById(created.id))!;
  }

  /**
   * @param id the category id
   * @param category the validated input
   * @returns the updated category, or undefined when it doesn't exist
   * @throws UniqueConstraintError when the name is taken
   */
  async update(
    id: number,
    category: CategoryDto,
  ): Promise<CategoryRecord | undefined> {
    const [count] = await this.categoryModel.update(toRow(category), {
      where: { id },
    });
    return count ? this.findById(id) : undefined;
  }

  /**
   * @param id the category id
   * @returns true when a row was deleted
   * @throws DatabaseError 23001 when events still use it (fk_event_category is RESTRICT, see isStillReferenced)
   */
  async remove(id: number): Promise<boolean> {
    return (await this.categoryModel.destroy({ where: { id } })) > 0;
  }
}
