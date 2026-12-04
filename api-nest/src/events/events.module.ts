import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CategoriesModule } from '../categories/categories.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { UsersModule } from '../users/users.module.js';
import { VenuesModule } from '../venues/venues.module.js';
import { Event } from './event.model.js';
import { EventsRepository } from './events.repository.js';
import { EventsScheduler } from './events.scheduler.js';
import { EventsService } from './events.service.js';
import { EventsResolver } from './graphql/events.resolver.js';
import { EventsLoader } from './graphql/events.loader.js';

/**
 * Events feature. Uses the loaders of categories, venues and users to resolve
 * each event's category, venue and organizer without one query per event.
 */
@Module({
  imports: [
    SequelizeModule.forFeature([Event]),
    CategoriesModule,
    VenuesModule,
    UsersModule,
    PermissionsModule,
  ],
  providers: [
    EventsService,
    EventsRepository,
    EventsResolver,
    EventsScheduler,
    EventsLoader,
  ],

  /**
   *Exports EventsService (who may manage an event) and EventsLoader for the registrations module.
   * */
  exports: [EventsService, EventsLoader],
})
export class EventsModule {}
