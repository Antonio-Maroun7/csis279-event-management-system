import { Injectable, Scope } from '@nestjs/common';
import DataLoader from 'dataloader';
import { VenueRecord, VenuesRepository } from '../venues.repository.js';

/**
 * One loader per request: every venue asked for while resolving a query
 * (e.g. `events { venue { name city } }` in step 8) is fetched in a single
 * SELECT ... WHERE id IN (...), instead of one query per event.
 */
@Injectable({ scope: Scope.REQUEST })
export class VenuesLoader extends DataLoader<number, VenueRecord | null> {
  /**
   * Creates the VenuesLoader; Nest provides the dependencies.
   * @param venuesRepository loads many venues at once
   */
  constructor(venuesRepository: VenuesRepository) {
    super(async (ids) => {
      const venues = await venuesRepository.findByIds([...ids]);
      const byId = new Map(venues.map((venue) => [venue.id, venue]));
      return ids.map((id) => byId.get(id) ?? null); // same order as the ids asked for
    });
  }
}
