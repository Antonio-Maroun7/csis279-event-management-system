import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { EventsModule } from '../events/events.module.js';
import {
  AttendeesResolver,
  RegistrationsResolver,
} from './graphql/registrations.resolver.js';
import { Registration } from './registration.model.js';
import { RegistrationsRepository } from './registrations.repository.js';
import { RegistrationsService } from './registrations.service.js';

/**
 * Registrations & tickets feature. Uses EventsService (who manages an event)
 * and EventsLoader (the event of each registration) from the events module.
 * The permission guard comes from the global PermissionsGuard.
 * Exports RegistrationsService for the face-recognition module (describeCheckIn).
 */
@Module({
  imports: [SequelizeModule.forFeature([Registration]), EventsModule],
  providers: [
    RegistrationsService,
    RegistrationsRepository,
    RegistrationsResolver,
    AttendeesResolver,
  ],
  exports: [RegistrationsService],
})
export class RegistrationsModule {}
