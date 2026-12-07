import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { CategoriesRepository } from './categories.repository.js';
import { CategoriesService } from './categories.service.js';
import { Category } from './category.model.js';
import { CategoriesLoader } from './graphql/categories.loader.js';
import { CategoriesResolver } from './graphql/categories.resolver.js';

/**
 * Categories feature. Exports CategoriesLoader for the events module (step 8).
 * Imports PermissionsModule to tell who may see hidden categories.
 */
@Module({
  imports: [SequelizeModule.forFeature([Category]), PermissionsModule],
  providers: [
    CategoriesService,
    CategoriesRepository,
    CategoriesResolver,
    CategoriesLoader,
  ],
  exports: [CategoriesLoader],
})
export class CategoriesModule {}
