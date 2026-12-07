import { eventsInvalidated } from "../../events/store/eventsSlice";
import { managedEventsInvalidated } from "../../events/store/managedEventsSlice";
import { registrationsInvalidated } from "../../registrations/store/registrationsSlice";

/**
 * What a live notification changes in the rest of the app.
 *
 * Each notification type lists the "invalidation actions" to dispatch. An
 * invalidation action marks a slice's data as stale, so the page that shows
 * it loads it again (the open event, "My tickets", the organizer dashboard...).
 * The mapping lives here, in one table, instead of inside the WebSocket hook.
 *
 * type        who receives it    what changed                 what to refresh
 * ---------   ----------------   --------------------------   -------------------------------
 * CANCELLED   attendees          the event was cancelled      my tickets, events (the open event)
 * UPDATED     attendees          new title, time or venue     my tickets, events (the open event)
 * REGISTERED  the attendee       their ticket was created     my tickets, events (seats left)
 * CHECKED_IN  the attendee       their ticket was checked in  my tickets
 * SOLD_OUT    the organizer      the last seat was taken      managed events, events
 * REMINDER    attendees          nothing (24 h before)        nothing
 */
export const REFRESH_AFTER_NOTIFICATION = {
  CANCELLED: ["registrationsInvalidated", "eventsInvalidated"],
  UPDATED: ["registrationsInvalidated", "eventsInvalidated"],
  REGISTERED: ["registrationsInvalidated", "eventsInvalidated"],
  CHECKED_IN: ["registrationsInvalidated"],
  SOLD_OUT: ["managedEventsInvalidated", "eventsInvalidated"],
  REMINDER: [],
};

/**
 * The action creators the table above can use, by name. Each one is exported
 * by the slice that owns the data (none of those slices imports this file, so
 * there is no import cycle). A name without an entry here is skipped.
 */
const INVALIDATION_ACTIONS = {
  eventsInvalidated,
  managedEventsInvalidated,
  registrationsInvalidated,
};

/**
 * Refreshes the data a notification makes stale (see the table above).
 * @param {{ type: string }} notification the notification received over the WebSocket
 * @returns {Function} a thunk; dispatching it returns the names of the actions dispatched
 */
export const refreshAfterNotification = (notification) => (dispatch) => {
  const names = REFRESH_AFTER_NOTIFICATION[notification.type] ?? [];
  const dispatched = [];

  names.forEach((name) => {
    const actionCreator = INVALIDATION_ACTIONS[name];
    if (actionCreator) {
      dispatch(actionCreator());
      dispatched.push(name);
    }
  });

  return dispatched;
};
