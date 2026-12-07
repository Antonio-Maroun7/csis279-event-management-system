import { Injectable, Scope } from '@nestjs/common';
import DataLoader from 'dataloader';
import { EventRecord, EventsRepository } from '../events.repository.js';

/**
 * One loader per request: every event asked for while resolving a query
 * (e.g. `myRegistrations { items { event { title } } }`) is fetched in a single
 * SELECT ... WHERE id IN (...), instead of one query per registration.
 */
@Injectable({ scope: Scope.REQUEST })
export class EventsLoader extends DataLoader<number, EventRecord | null> {
  /**
   * Creates the EventsLoader; Nest provides the dependencies.
   * @param eventsRepository loads many events at once
   */
  constructor(eventsRepository: EventsRepository) {
    super(async (ids) => {
      const events = await eventsRepository.findByIds([...ids]);
      const byId = new Map(events.map((event) => [event.id, event]));
      return ids.map((id) => byId.get(id) ?? null); // same order as the ids asked for
    });
  }
}
