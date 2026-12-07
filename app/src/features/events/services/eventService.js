import graphqlFetch from "../../../shared/api/graphqlFetch";
import { compactFilter } from "../../../shared/utils/format";
import { getGraphqlWsClient } from "../../../shared/api/graphqlWsClient";

/**
 * Every field the event pages show; shared by all the queries and mutations
 * so a returned event always has the same shape.
 */
export const EVENT_FIELDS = `
  id title description startTime endTime capacity price status
  seatsTaken seatsLeft isPast categoryId venueId organizerId
  createdAt updatedAt
  category { id name isActive }
  venue { id name address city maxCapacity }
  organizer { id firstName lastName }
`;

// a page of events (the public list and the organizer list)
const PAGE_FIELDS = "page limit total totalPages";

// the numbers above the organizer's table
const EVENT_COUNTS = `
  total draft published upcoming completed cancelled nextStartTime
`;

/**
 * query events: the public list (published, not ended, soonest first).
 * @param {{ search?: string, categoryId?: number, city?: string, page?: number, limit?: number }} [filter]
 * @returns {Promise<{ items: Object[], page: number, limit: number, total: number, totalPages: number }>}
 */
export const getEvents = async (filter = {}) => {
  const data = await graphqlFetch(
    `query Events($filter: EventFilterInput) {
      events(filter: $filter) { ${PAGE_FIELDS} items { ${EVENT_FIELDS} } }
    }`,
    { filter: compactFilter(filter) },
  );
  return data.events;
};

/**
 * query event: one event (drafts are only visible to their manager).
 * @param {number} id
 * @returns {Promise<Object>} the event
 * @throws {ApiError} NOT_FOUND when it does not exist or is not visible to the user
 */
export const getEvent = async (id) => {
  const data = await graphqlFetch(
    `query Event($id: Int!) { event(id: $id) { ${EVENT_FIELDS} } }`,
    { id },
  );
  return data.event;
};

/**
 * query myEvents: the organizer's (or admin's) events with the counts of
 * every status, ignoring the filter.
 * @param {{ search?: string, status?: string, page?: number, limit?: number }} [filter]
 *   status: "DRAFT" | "PUBLISHED" | "CANCELLED" | "COMPLETED"
 * @returns {Promise<{ items: Object[], page: number, limit: number, total: number,
 *   totalPages: number, counts: { total: number, draft: number, published: number,
 *   upcoming: number, completed: number, cancelled: number, nextStartTime: string|null } }>}
 */
export const getManagedEvents = async (filter = {}) => {
  const data = await graphqlFetch(
    `query MyEvents($filter: ManagedEventFilterInput) {
      myEvents(filter: $filter) {
        ${PAGE_FIELDS}
        counts { ${EVENT_COUNTS} }
        items { ${EVENT_FIELDS} }
      }
    }`,
    { filter: compactFilter(filter) },
  );
  return data.myEvents;
};

/**
 * mutation createEvent.
 * @param {{ title: string, description?: string, categoryId: number, venueId: number,
 *   capacity: number, startTime: string, endTime: string, price: number, publish?: boolean }} input
 *   publish: true publishes it right away, otherwise it is saved as a draft
 * @returns {Promise<Object>} the created event
 * @throws {ApiError} e.g. "<venue> is already booked at that time..."
 */
export const createEvent = async (input) => {
  const data = await graphqlFetch(
    `mutation CreateEvent($input: CreateEventInput!) {
      createEvent(input: $input) { ${EVENT_FIELDS} }
    }`,
    { input },
  );
  return data.createEvent;
};

/**
 * mutation updateEvent: every field is sent.
 * @param {number} id
 * @param {{ title: string, description?: string, categoryId: number, venueId: number,
 *   capacity: number, startTime: string, endTime: string, price: number }} input
 * @returns {Promise<Object>} the updated event
 */
export const updateEvent = async (id, input) => {
  const data = await graphqlFetch(
    `mutation UpdateEvent($id: Int!, $input: EventInput!) {
      updateEvent(id: $id, input: $input) { ${EVENT_FIELDS} }
    }`,
    { id, input },
  );
  return data.updateEvent;
};

/**
 * mutation publishEvent: a draft becomes visible to attendees.
 * @param {number} id
 * @returns {Promise<Object>} the published event
 */
export const publishEvent = async (id) => {
  const data = await graphqlFetch(
    `mutation PublishEvent($id: Int!) {
      publishEvent(id: $id) { ${EVENT_FIELDS} }
    }`,
    { id },
  );
  return data.publishEvent;
};

/**
 * mutation cancelEvent: registrations stay in the history.
 * @param {number} id
 * @returns {Promise<Object>} the cancelled event
 */
export const cancelEvent = async (id) => {
  const data = await graphqlFetch(
    `mutation CancelEvent($id: Int!) {
      cancelEvent(id: $id) { ${EVENT_FIELDS} }
    }`,
    { id },
  );
  return data.cancelEvent;
};

/**
 * mutation deleteEvent: drafts only.
 * @param {number} id
 * @returns {Promise<boolean>} true when deleted
 */
export const deleteEvent = async (id) => {
  const data = await graphqlFetch(
    `mutation DeleteEvent($id: Int!) { deleteEvent(id: $id) }`,
    { id },
  );
  return data.deleteEvent;
};

/**
 * subscription eventSeatsChanged over the WebSocket: the seats of one event,
 * each time a registration or the event changes. Public: works for visitors
 * (no token), drafts are never sent.
 * @param {number} eventId the event shown on the page
 * @param {(seats: { eventId: number, seatsTaken: number, seatsLeft: number,
 *   status: string }) => void} onSeats called with each change
 * @returns {() => void} a function that stops the subscription
 */
export const subscribeToEventSeats = (eventId, onSeats) =>
  getGraphqlWsClient().subscribe(
    {
      query: `subscription EventSeats($eventId: Int!) {
        eventSeatsChanged(eventId: $eventId) { eventId seatsTaken seatsLeft status }
      }`,
      variables: { eventId },
    },
    {
      next: (result) => {
        if (result.data?.eventSeatsChanged) {
          onSeats(result.data.eventSeatsChanged);
        }
      },
      // the socket failed: the page keeps the seats of its last load
      error: () => {},
      complete: () => {},
    },
  );
