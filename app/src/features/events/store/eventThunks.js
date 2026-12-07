import { createAsyncThunk } from "@reduxjs/toolkit";
import forSession from "../../../shared/api/forSession";
import * as eventService from "../services/eventService";

/**
 * The organizer's event mutations. They live in their own file because two
 * slices (eventsSlice and managedEventsSlice) must both react to them
 * (mark their data as stale) and neither may import the other.
 *
 * Every thunk resolves to the saved event; call it with `.unwrap()` to get
 * the event, or to catch the API's message (shown in the form).
 */

/**
 * Creates an event, as a draft or published right away.
 * @param {{ input: Object, publish?: boolean }} arg `input` is the form body
 *   (camelCase, ISO dates with timezone); `publish` publishes it at once
 * @returns {Promise<Object>} the created event
 */
export const createEvent = createAsyncThunk(
  "events/create",
  ({ input, publish = false }) =>
    forSession(() => eventService.createEvent({ ...input, publish })),
);

/**
 * Saves the changes of an event and optionally publishes the draft.
 * @param {{ id: number, input: Object, publish?: boolean }} arg
 * @returns {Promise<Object>} the updated (and maybe published) event
 */
export const updateEvent = createAsyncThunk(
  "events/update",
  ({ id, input, publish = false }) =>
    forSession(async () => {
      const updated = await eventService.updateEvent(id, input);
      return publish ? eventService.publishEvent(id) : updated;
    }),
);

/**
 * Publishes a draft.
 * @param {number} id
 * @returns {Promise<Object>} the published event
 */
export const publishEvent = createAsyncThunk("events/publish", (id) =>
  forSession(() => eventService.publishEvent(id)),
);

/**
 * Cancels an event (its registrations stay in the history).
 * @param {number} id
 * @returns {Promise<Object>} the cancelled event
 */
export const cancelEvent = createAsyncThunk("events/cancel", (id) =>
  forSession(() => eventService.cancelEvent(id)),
);

/**
 * Deletes a draft.
 * @param {number} id
 * @returns {Promise<boolean>} true when deleted
 */
export const deleteEvent = createAsyncThunk("events/delete", (id) =>
  forSession(() => eventService.deleteEvent(id)),
);

/** All the mutations: the slices mark their data stale when one settles. */
export const eventMutations = [
  createEvent,
  updateEvent,
  publishEvent,
  cancelEvent,
  deleteEvent,
];
