import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CategoriesRepository } from './categories.repository.js';
import { CategoriesService } from './categories.service.js';
import { Category } from './category.model.js';
import { CategoriesLoader } from './graphql/categories.loader.js';
import { CategoriesResolver } from './graphql/categories.resolver.js';

/**
 * Categories feature. Exports CategoriesLoader for the events module (step 8).
 */
@Module({
  imports: [SequelizeModule.forFeature([Category])],
  providers: [
    CategoriesService,
    CategoriesRepository,
    CategoriesResolver,
    CategoriesLoader,
  ],
  exports: [CategoriesLoader],
})
export class CategoriesModule {}
