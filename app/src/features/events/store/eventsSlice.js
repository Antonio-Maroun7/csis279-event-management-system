import { createAsyncThunk, createSlice, isAnyOf } from "@reduxjs/toolkit";
import forSession from "../../../shared/api/forSession";
import { sessionEnded } from "../../auth/store/authSlice";
import * as eventService from "../services/eventService";
import { eventMutations } from "./eventThunks";

// a cached answer is reused for this long; after it, the next visit reloads
const FRESH_FOR_MS = 30_000;

/**
 * Public events: the list page (with its filters) and a cache of the event
 * details pages.
 *
 * state.events = {
 *   list: { items, page, limit, total, totalPages, key, status, error,
 *           requestId, stale, fetchedAt },
 *   details: { [eventId]: { event, status, error, errorCode, requestId,
 *                           stale, fetchedAt } }
 * }
 * - key: JSON of the filter the items belong to
 * - stale: set by eventsInvalidated; the page reloads it even if it is fresh
 * - status: "idle" | "loading" | "succeeded" | "failed"
 */
const emptyList = () => ({
  items: [],
  page: 1,
  limit: 9,
  total: 0,
  totalPages: 1,
  key: null,
  status: "idle",
  error: null,
  requestId: null,
  stale: false,
  fetchedAt: 0,
});

const initialState = { list: emptyList(), details: {} };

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
 * Loads one page of the public list. Skipped while the same filter is
 * loading, or when its answer is still fresh and nothing invalidated it.
 * @param {{ search?: string, categoryId?: number, city?: string, page?: number, limit?: number }} filter
 * @returns {Function} a thunk resolving to { page object, key, fetchedAt }
 */
export const fetchEvents = createAsyncThunk(
  "events/fetchList",
  async (filter) => {
    const page = await forSession(() => eventService.getEvents(filter));
    return { ...page, fetchedAt: Date.now() };
  },
  {
    condition: (filter, { getState }) => {
      const { status, key, stale, fetchedAt } = getState().events.list;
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
 * Loads one event for the details page (cached by id, like the list).
 * @param {number} id
 * @returns {Function} a thunk resolving to { event, fetchedAt }
 */
export const fetchEvent = createAsyncThunk(
  "events/fetchOne",
  async (id) => {
    const event = await forSession(() => eventService.getEvent(id));
    return { event, fetchedAt: Date.now() };
  },
  {
    condition: (id, { getState }) => {
      const entry = getState().events.details[id];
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

const eventsSlice = createSlice({
  name: "events",
  initialState,
  reducers: {
    /**
     * Marks everything cached as out of date (an event was created, changed,
     * cancelled, or someone registered). Mounted pages reload by themselves.
     */
    eventsInvalidated: (state) => {
      state.list.stale = true;
      Object.values(state.details).forEach((entry) => {
        entry.stale = true;
      });
    },
    /**
     * Live seat numbers (subscription eventSeatsChanged) for one event: the
     * cached details and the card of the list are updated in place, no reload.
     * payload: { eventId, seatsTaken, seatsLeft, status }
     */
    seatsChanged: (state, action) => {
      const { eventId, seatsTaken, seatsLeft, status } = action.payload;
      const apply = (event) => {
        if (event?.id === eventId) {
          Object.assign(event, { seatsTaken, seatsLeft, status });
        }
      };
      apply(state.details[eventId]?.event);
      state.list.items.forEach(apply);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchEvents.pending, (state, action) => {
        const { list } = state;
        const key = toFilterKey(action.meta.arg);
        // another filter: the old items would be wrong, drop them
        if (list.key !== key) {
          Object.assign(list, emptyList(), { key });
        }
        list.status = "loading";
        list.error = null;
        list.stale = false;
        list.requestId = action.meta.requestId;
      })
      .addCase(fetchEvents.fulfilled, (state, action) => {
        const { list } = state;
        // only the latest request may write (filters change while typing)
        if (list.requestId !== action.meta.requestId) return;
        const { items, page, limit, total, totalPages, fetchedAt } =
          action.payload;
        Object.assign(list, {
          items,
          page,
          limit,
          total,
          totalPages,
          fetchedAt,
          status: "succeeded",
        });
      })
      .addCase(fetchEvents.rejected, (state, action) => {
        if (state.list.requestId !== action.meta.requestId) return;
        state.list.status = "failed";
        state.list.error = action.error.message;
      })
      .addCase(fetchEvent.pending, (state, action) => {
        const id = action.meta.arg;
        const entry = state.details[id] ?? {
          event: null,
          errorCode: null,
          fetchedAt: 0,
        };
        Object.assign(entry, {
          status: "loading",
          error: null,
          errorCode: null,
          stale: false,
          requestId: action.meta.requestId,
        });
        state.details[id] = entry;
      })
      .addCase(fetchEvent.fulfilled, (state, action) => {
        const entry = state.details[action.meta.arg];
        if (entry?.requestId !== action.meta.requestId) return;
        entry.status = "succeeded";
        entry.event = action.payload.event;
        entry.fetchedAt = action.payload.fetchedAt;
      })
      .addCase(fetchEvent.rejected, (state, action) => {
        const entry = state.details[action.meta.arg];
        if (entry?.requestId !== action.meta.requestId) return;
        entry.status = "failed";
        entry.error = action.error.message;
        entry.errorCode = action.error.code ?? null;
        // a NOT_FOUND event must not keep showing an old copy
        entry.event = null;
      })
      .addCase(sessionEnded, () => initialState)
      // a mutation that failed may still have changed something (or the data
      // is not what the user saw): reload either way
      .addMatcher(
        isAnyOf(
          ...eventMutations.flatMap((thunk) => [
            thunk.fulfilled,
            thunk.rejected,
          ]),
        ),
        (state) => {
          state.list.stale = true;
          Object.values(state.details).forEach((entry) => {
            entry.stale = true;
          });
        },
      );
  },
});

/** Action: every cached event is out of date; the pages that show them reload. */
export const eventsInvalidated = eventsSlice.actions.eventsInvalidated;

/** Action: live seat numbers of one event. payload: { eventId, seatsTaken, seatsLeft, status }. */
export const seatsChanged = eventsSlice.actions.seatsChanged;

// ── Selectors ────────────────────────────────────────────────

/**
 * @param {Object} state the Redux state
 * @returns {Object} the public list: { items, page, totalPages, total, status, error, stale }
 */
export const selectEventsList = (state) => state.events.list;

/**
 * Only a load with nothing to show yet needs a spinner; reloads of the same
 * filter keep the old cards until the new ones arrive.
 * @param {Object} state the Redux state
 * @returns {boolean}
 */
export const selectEventsListLoading = ({ events: { list } }) =>
  list.status === "idle" ||
  (list.status === "loading" && list.items.length === 0);

/**
 * @param {Object} state the Redux state
 * @param {number|string} id the event id
 * @returns {{ event: Object|null, status: string, error: string|null,
 *   errorCode: string|null, stale: boolean }|undefined} the cached details, undefined before the first load
 */
export const selectEventEntry = (state, id) => state.events.details[id];

export default eventsSlice.reducer;
