import { createAsyncThunk, createSlice, isAnyOf } from "@reduxjs/toolkit";
import forSession from "../../../shared/api/forSession";
import { sessionEnded } from "../../auth/store/authSlice";
import { eventMutations } from "../../events/store/eventThunks";
import { eventsInvalidated } from "../../events/store/eventsSlice";
import * as registrationService from "../services/registrationService";

// a cached answer is reused for this long; after it, the next visit reloads
const FRESH_FOR_MS = 30_000;

const EMPTY_COUNTS = { upcoming: 0, past: 0, cancelled: 0 };

/**
 * The attendee's registrations.
 *
 * state.registrations = {
 *   tickets: { items, page, limit, total, totalPages,
 *     counts: { upcoming, past, cancelled }, key (JSON of the filter: tab, page),
 *     status, error, requestId, stale, fetchedAt },
 *   mine: { [eventId]: { registration: Object|null, status, error, requestId,
 *     stale, fetchedAt } }   // the box on the event details page
 * }
 */
const emptyTickets = () => ({
  items: [],
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 1,
  counts: EMPTY_COUNTS,
  key: null,
  status: "idle",
  error: null,
  requestId: null,
  stale: false,
  fetchedAt: 0,
});

const initialState = { tickets: emptyTickets(), mine: {} };

/**
 * Turns a filter into a stable string, ignoring empty values.
 * @param {Object} [filter]
 * @returns {string}
 */
const toFilterKey = (filter = {}) =>
  JSON.stringify(
    Object.fromEntries(
      Object.entries(filter).filter(
        ([, value]) => value !== "" && value != null,
      ),
    ),
  );

/**
 * Loads one page of "My tickets" (a tab). Skipped while the same filter is
 * loading, or when its answer is still fresh and nothing invalidated it.
 * @param {{ tab?: "UPCOMING"|"PAST"|"CANCELLED", page?: number, limit?: number }} filter
 * @returns {Function} a thunk resolving to the page, its counts and fetchedAt
 */
export const fetchMyRegistrations = createAsyncThunk(
  "registrations/fetchMine",
  async (filter) => {
    const page = await forSession(() =>
      registrationService.getMyRegistrations(filter),
    );
    return { ...page, fetchedAt: Date.now() };
  },
  {
    condition: (filter, { getState }) => {
      const { status, key, stale, fetchedAt } =
        getState().registrations.tickets;
      if (key !== toFilterKey(filter)) return true;
      // loading: only start another request if something changed meanwhile
      if (status === "loading") return stale;
      return !(
        status === "succeeded" &&
        !stale &&
        Date.now() - fetchedAt < FRESH_FOR_MS
      );
    },
  },
);

/**
 * Loads the user's registration for one event (null when not registered).
 * @param {number} eventId
 * @returns {Function} a thunk resolving to { registration, fetchedAt }
 */
export const fetchMyRegistration = createAsyncThunk(
  "registrations/fetchForEvent",
  async (eventId) => {
    const registration = await forSession(() =>
      registrationService.getMyRegistration(eventId),
    );
    return { registration, fetchedAt: Date.now() };
  },
  {
    condition: (eventId, { getState }) => {
      const entry = getState().registrations.mine[eventId];
      if (!entry) return true;
      if (entry.status === "loading") return entry.stale;
      return !(
        entry.status === "succeeded" &&
        !entry.stale &&
        Date.now() - entry.fetchedAt < FRESH_FOR_MS
      );
    },
  },
);

/**
 * Takes a seat. Whatever the answer, the events are marked stale: after a
 * "sold out" the seats shown were wrong, after a success they changed.
 * @param {number} eventId
 * @returns {Function} a thunk resolving to the new registration (use .unwrap()
 *   to catch the CONFLICT message)
 */
export const registerForEvent = createAsyncThunk(
  "registrations/register",
  async (eventId, { dispatch }) => {
    try {
      return await forSession(() =>
        registrationService.registerForEvent(eventId),
      );
    } finally {
      dispatch(eventsInvalidated());
    }
  },
);

/**
 * Gives the seat back (from the event page or from My tickets).
 * @param {{ id: number, eventId: number }} registration the registration to cancel
 * @returns {Function} a thunk resolving to the cancelled registration
 */
export const cancelRegistration = createAsyncThunk(
  "registrations/cancel",
  async ({ id }, { dispatch }) => {
    try {
      return await forSession(() => registrationService.cancelRegistration(id));
    } finally {
      dispatch(eventsInvalidated());
    }
  },
);

const registrationsSlice = createSlice({
  name: "registrations",
  initialState,
  reducers: {
    /**
     * Marks every cached registration as out of date (a ticket was created,
     * cancelled or checked in, an event was cancelled...). Mounted pages
     * reload by themselves.
     */
    registrationsInvalidated: (state) => {
      state.tickets.stale = true;
      Object.values(state.mine).forEach((entry) => {
        entry.stale = true;
      });
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMyRegistrations.pending, (state, action) => {
        const { tickets } = state;
        const key = toFilterKey(action.meta.arg);
        // another tab or page: the old cards would be wrong (counts stay valid)
        if (tickets.key !== key) {
          const { counts } = tickets;
          Object.assign(tickets, emptyTickets(), { key, counts });
        }
        tickets.status = "loading";
        tickets.error = null;
        tickets.stale = false;
        tickets.requestId = action.meta.requestId;
      })
      .addCase(fetchMyRegistrations.fulfilled, (state, action) => {
        const { tickets } = state;
        // only the latest request may write (the user switches tabs quickly)
        if (tickets.requestId !== action.meta.requestId) return;
        const { items, page, limit, total, totalPages, counts, fetchedAt } =
          action.payload;
        Object.assign(tickets, {
          items,
          page,
          limit,
          total,
          totalPages,
          counts,
          fetchedAt,
          status: "succeeded",
        });
      })
      .addCase(fetchMyRegistrations.rejected, (state, action) => {
        if (state.tickets.requestId !== action.meta.requestId) return;
        state.tickets.status = "failed";
        state.tickets.error = action.error.message;
      })
      .addCase(fetchMyRegistration.pending, (state, action) => {
        const eventId = action.meta.arg;
        const entry = state.mine[eventId] ?? {
          registration: null,
          fetchedAt: 0,
        };
        Object.assign(entry, {
          status: "loading",
          error: null,
          stale: false,
          requestId: action.meta.requestId,
        });
        state.mine[eventId] = entry;
      })
      .addCase(fetchMyRegistration.fulfilled, (state, action) => {
        const entry = state.mine[action.meta.arg];
        if (entry?.requestId !== action.meta.requestId) return;
        entry.status = "succeeded";
        entry.registration = action.payload.registration;
        entry.fetchedAt = action.payload.fetchedAt;
      })
      .addCase(fetchMyRegistration.rejected, (state, action) => {
        const entry = state.mine[action.meta.arg];
        if (entry?.requestId !== action.meta.requestId) return;
        entry.status = "failed";
        entry.error = action.error.message;
      })
      .addCase(registerForEvent.fulfilled, (state, action) => {
        const eventId = action.meta.arg;
        state.mine[eventId] = {
          registration: action.payload,
          status: "succeeded",
          error: null,
          requestId: null,
          stale: false,
          fetchedAt: Date.now(),
        };
        state.tickets.stale = true;
      })
      .addCase(cancelRegistration.fulfilled, (state, action) => {
        const entry = state.mine[action.meta.arg.eventId];
        if (entry) {
          entry.registration = null;
          entry.status = "succeeded";
          entry.stale = false;
        }
        state.tickets.stale = true;
      })
      // a refused register / cancel (sold out, already registered...) means
      // what we showed was out of date: ask the API again
      .addCase(registerForEvent.rejected, (state, action) => {
        const entry = state.mine[action.meta.arg];
        if (entry) entry.stale = true;
        state.tickets.stale = true;
      })
      .addCase(cancelRegistration.rejected, (state, action) => {
        const entry = state.mine[action.meta.arg.eventId];
        if (entry) entry.stale = true;
        state.tickets.stale = true;
      })
      .addCase(sessionEnded, () => initialState)
      // the organizer changed or cancelled an event: tickets show its data
      .addMatcher(
        isAnyOf(
          ...eventMutations.flatMap((thunk) => [
            thunk.fulfilled,
            thunk.rejected,
          ]),
        ),
        (state) => {
          state.tickets.stale = true;
        },
      );
  },
});

/** Action: every cached registration is out of date (My tickets and the registration box reload). */
export const registrationsInvalidated =
  registrationsSlice.actions.registrationsInvalidated;

// ── Selectors ────────────────────────────────────────────────

/**
 * @param {Object} state the Redux state
 * @returns {Object} "My tickets": items, page, totalPages, total, counts, status, error, stale
 */
export const selectTickets = (state) => state.registrations.tickets;

/**
 * Only a load with nothing to show yet needs a spinner; reloads keep the old
 * cards until the new ones arrive.
 * @param {Object} state the Redux state
 * @returns {boolean}
 */
export const selectTicketsLoading = ({ registrations: { tickets } }) =>
  tickets.status === "idle" ||
  (tickets.status === "loading" && tickets.items.length === 0);

/**
 * @param {Object} state the Redux state
 * @param {number} eventId
 * @returns {{ registration: Object|null, status: string, error: string|null,
 *   stale: boolean }|undefined} the cached registration for the event
 */
export const selectMyRegistration = (state, eventId) =>
  state.registrations.mine[eventId];

export default registrationsSlice.reducer;
