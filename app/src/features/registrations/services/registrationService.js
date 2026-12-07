import graphqlFetch from "../../../shared/api/graphqlFetch";
import { compactFilter } from "../../../shared/utils/format";
import { EVENT_FIELDS } from "../../events/services/eventService";

// what a registration shows: its status, the ticket and the whole event
// (title, date, venue...) so "My tickets" needs no second request
const REGISTRATION_FIELDS = `
  id eventId userId status registeredAt cancelledAt
  ticket { code checkedInAt }
  event { ${EVENT_FIELDS} }
`;

/** One row of the organizer's attendee table (the event is already known there). */
export const ATTENDEE_FIELDS = `
  id eventId userId status firstName lastName email registeredAt cancelledAt
  ticket { code checkedInAt }
`;

/**
 * query myRegistrations: "My tickets", one tab at a time.
 * @param {{ tab?: "UPCOMING"|"PAST"|"CANCELLED", page?: number, limit?: number }} [filter]
 * @returns {Promise<{ items: Object[], page: number, limit: number, total: number,
 *   totalPages: number, counts: { upcoming: number, past: number, cancelled: number } }>}
 */
export const getMyRegistrations = async (filter = {}) => {
  const data = await graphqlFetch(
    `query MyRegistrations($filter: MyRegistrationFilterInput) {
      myRegistrations(filter: $filter) {
        page limit total totalPages
        counts { upcoming past cancelled }
        items { ${REGISTRATION_FIELDS} }
      }
    }`,
    { filter: compactFilter(filter) },
  );
  return data.myRegistrations;
};

/**
 * query myRegistration: the logged-in user's confirmed registration for an event.
 * @param {number} eventId
 * @returns {Promise<Object|null>} the registration, or null when not registered
 */
export const getMyRegistration = async (eventId) => {
  const data = await graphqlFetch(
    `query MyRegistration($eventId: Int!) {
      myRegistration(eventId: $eventId) { ${REGISTRATION_FIELDS} }
    }`,
    { eventId },
  );
  return data.myRegistration;
};

/**
 * mutation registerForEvent (needs registrations:create).
 * @param {number} eventId
 * @returns {Promise<Object>} the new registration with its ticket
 * @throws {ApiError} CONFLICT: "This event is sold out", "Registration is closed...",
 *   "You are already registered..."
 */
export const registerForEvent = async (eventId) => {
  const data = await graphqlFetch(
    `mutation RegisterForEvent($eventId: Int!) {
      registerForEvent(eventId: $eventId) { ${REGISTRATION_FIELDS} }
    }`,
    { eventId },
  );
  return data.registerForEvent;
};

/**
 * mutation cancelRegistration: gives the seat back.
 * @param {number} id the registration id
 * @returns {Promise<Object>} the cancelled registration
 * @throws {ApiError} CONFLICT when already cancelled, checked in or the event started
 */
export const cancelRegistration = async (id) => {
  const data = await graphqlFetch(
    `mutation CancelRegistration($id: Int!) {
      cancelRegistration(id: $id) { ${REGISTRATION_FIELDS} }
    }`,
    { id },
  );
  return data.cancelRegistration;
};

/**
 * query eventAttendees: the confirmed attendees of an event (organizer / admin).
 * @param {number} eventId
 * @param {{ search?: string, checkedIn?: boolean, page?: number, limit?: number }} [filter]
 *   checkedIn: true = only checked in, false = only not yet, missing = everybody
 * @returns {Promise<{ items: Object[], page: number, limit: number, total: number,
 *   totalPages: number, stats: { capacity: number, registered: number,
 *   checkedIn: number, checkInRate: number } }>}
 * @throws {ApiError} FORBIDDEN (not their event) / NOT_FOUND
 */
export const getEventAttendees = async (eventId, filter = {}) => {
  const data = await graphqlFetch(
    `query EventAttendees($eventId: Int!, $filter: AttendeeFilterInput) {
      eventAttendees(eventId: $eventId, filter: $filter) {
        page limit total totalPages
        stats { capacity registered checkedIn checkInRate }
        items { ${ATTENDEE_FIELDS} }
      }
    }`,
    { eventId, filter: compactFilter(filter) },
  );
  return data.eventAttendees;
};

/**
 * mutation checkInTicket.
 * @param {number} eventId
 * @param {string} ticketCode e.g. "EVT-X8K2P9T" (trimmed and uppercased here)
 * @returns {Promise<{ message: string, registration: Object }>} message is
 *   e.g. "Sara Haddad checked in"
 * @throws {ApiError} NOT_FOUND (unknown code) / CONFLICT ("... was already
 *   checked in", "This registration was cancelled", "This event was cancelled")
 */
export const checkInTicket = async (eventId, ticketCode) => {
  const data = await graphqlFetch(
    `mutation CheckInTicket($input: CheckInInput!) {
      checkInTicket(input: $input) {
        message
        registration { ${ATTENDEE_FIELDS} }
      }
    }`,
    { input: { eventId, ticketCode: ticketCode.trim().toUpperCase() } },
  );
  return data.checkInTicket;
};
