import { PubSub } from 'graphql-subscriptions';

/**
 * Injection token of the PubSub that carries seat changes from
 * EventSeatsListener to the `eventSeatsChanged` subscriptions.
 * In memory is enough: every API instance LISTENs to PostgreSQL itself.
 */
export const EVENT_SEATS_PUB_SUB = 'EVENT_SEATS_PUB_SUB';

/** The PubSub provider of EventsModule. */
export const eventSeatsPubSubProvider = {
  provide: EVENT_SEATS_PUB_SUB,
  useValue: new PubSub(),
};

/**
 * One channel per event: a page only receives the event it shows.
 * @param eventId the event
 * @returns the PubSub channel name, e.g. "event_seats:12"
 */
export const eventSeatsChannel = (eventId: number): string =>
  `event_seats:${eventId}`;
