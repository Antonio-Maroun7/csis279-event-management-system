import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { VenuesLoader } from './graphql/venues.loader.js';
import { VenuesResolver } from './graphql/venues.resolver.js';
import { Venue } from './venue.model.js';
import { VenuesRepository } from './venues.repository.js';
import { VenuesService } from './venues.service.js';

/**
 * Venues feature. Exports VenuesLoader for the events module (step 8).
 */
@Module({
  imports: [SequelizeModule.forFeature([Venue])],
  providers: [VenuesService, VenuesRepository, VenuesResolver, VenuesLoader],
  exports: [VenuesLoader],
})
export class VenuesModule {}
