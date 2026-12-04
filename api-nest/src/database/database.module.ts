import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SequelizeModule } from '@nestjs/sequelize';
import { ModelCtor } from 'sequelize-typescript';
import { Permission } from '../permissions/permission.model.js';
import { RolePermission } from '../roles/role-permission.model.js';
import { Role } from '../roles/role.model.js';
import { UserRole } from '../roles/user-role.model.js';
import { User } from '../users/user.model.js';
import { Category } from '../categories/category.model.js';
import { Venue } from '../venues/venue.model.js';
import { Event } from '../events/event.model.js';
import { Registration } from `../registrations/registrations.module.js`;
import { Notification } from '../notifications/notification.model.js';

/**
 * Every Sequelize model is registered here so associations between modules
 * resolve (an Event belongs to a Venue, a Registration to a User, ...).
 * Each feature module still calls SequelizeModule.forFeature() for the models it injects.
 * Models are added step by step as each feature is built.
 */
export const models: ModelCtor[] = [
  User,
  Role,
  UserRole,
  Permission,
  RolePermission,
  Category,
  Venue,
  Event,
  Registration,
  Notification,
];

/**
 * Connects to PostgreSQL with the values of api-nest/.env.
 * The tables are created by database/event_management_system.sql and the
 * migrations, never by Sequelize (synchronize: false).
 */
@Module({
  imports: [
    SequelizeModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        dialect: 'postgres',
        host: config.get<string>('DB_HOST'),
        port: Number(config.get('DB_PORT') ?? 5432),
        username: config.get<string>('DB_USER'),
        password: config.get<string>('DB_PASSWORD'),
        database: config.get<string>('DB_NAME'),
        models,
        // the schema belongs to the SQL files: Sequelize must never change it
        synchronize: false,
        logging: false,
      }),
    }),
  ],
})
export class DatabaseModule {}
