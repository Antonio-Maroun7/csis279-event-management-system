import { Injectable, Scope } from '@nestjs/common';
import DataLoader from 'dataloader';
import {
  CategoriesRepository,
  CategoryRecord,
} from '../categories.repository.js';

/**
 * One loader per request: every category asked for while resolving a query
 * (e.g. `events { category { name } }` in step 8) is fetched in a single
 * SELECT ... WHERE id IN (...), instead of one query per event (the "N+1" problem).
 */
@Injectable({ scope: Scope.REQUEST })
export class CategoriesLoader extends DataLoader<
  number,
  CategoryRecord | null
> {
  /**
   * Creates the CategoriesLoader; Nest provides the dependencies.
   * @param categoriesRepository loads many categories at once
   */
  constructor(categoriesRepository: CategoriesRepository) {
    super(async (ids) => {
      const categories = await categoriesRepository.findByIds([...ids]);
      const byId = new Map(
        categories.map((category) => [category.id, category]),
      );
      return ids.map((id) => byId.get(id) ?? null); // same order as the ids asked for
    });
  }
}
