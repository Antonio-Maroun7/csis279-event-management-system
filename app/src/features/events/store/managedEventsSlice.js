import { createAsyncThunk, createSlice, isAnyOf } from "@reduxjs/toolkit";
import forSession from "../../../shared/api/forSession";
import { sessionEnded } from "../../auth/store/authSlice";
import * as eventService from "../services/eventService";
import { eventMutations } from "./eventThunks";

// a cached answer is reused for this long; after it, the next visit reloads
const FRESH_FOR_MS = 30_000;

const EMPTY_COUNTS = {
  total: 0,
  draft: 0,
  published: 0,
  upcoming: 0,
  completed: 0,
  cancelled: 0,
  nextStartTime: null,
};

/**
 * The organizer's own events (dashboard table + the numbers above it).
 *
 * state.managedEvents = {
 *   items, page, limit, total, totalPages,
 *   counts: { total, draft, published, upcoming, completed, cancelled, nextStartTime },
 *   key: JSON of the filter the items belong to,
 *   status: "idle" | "loading" | "succeeded" | "failed", error,
 *   requestId: the request whose answer we are waiting for,
 *   stale: set by managedEventsInvalidated / any event mutation,
 *   fetchedAt
 * }
 */
const emptyState = () => ({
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
 * Loads one page of the organizer's events. Skipped while the same filter
 * is loading, or when its answer is still fresh and nothing invalidated it.
 * @param {{ search?: string, status?: string, page?: number, limit?: number }} filter
 * @returns {Function} a thunk resolving to the page, its counts and fetchedAt
 */
export const fetchManagedEvents = createAsyncThunk(
  "managedEvents/fetch",
  async (filter) => {
    const page = await forSession(() => eventService.getManagedEvents(filter));
    return { ...page, fetchedAt: Date.now() };
  },
  {
    condition: (filter, { getState }) => {
      const { status, key, stale, fetchedAt } = getState().managedEvents;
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

const managedEventsSlice = createSlice({
  name: "managedEvents",
  initialState: emptyState,
  reducers: {
    /**
     * Marks the table and the counts as out of date (an event was created,
     * changed, cancelled, or a registration changed). A mounted dashboard
     * reloads by itself.
     */
    managedEventsInvalidated: (state) => {
      state.stale = true;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchManagedEvents.pending, (state, action) => {
        const key = toFilterKey(action.meta.arg);
        // another filter: the old rows would be wrong (the counts stay valid)
        if (state.key !== key) {
          const { counts } = state;
          Object.assign(state, emptyState(), { key, counts });
        }
        state.status = "loading";
        state.error = null;
        state.stale = false;
        state.requestId = action.meta.requestId;
      })
      .addCase(fetchManagedEvents.fulfilled, (state, action) => {
        // only the latest request may write (filters change while typing)
        if (state.requestId !== action.meta.requestId) return;
        const { items, page, limit, total, totalPages, counts, fetchedAt } =
          action.payload;
        Object.assign(state, {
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
      .addCase(fetchManagedEvents.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.status = "failed";
        state.error = action.error.message;
      })
      .addCase(sessionEnded, emptyState)
      // a failed mutation may still have changed something: reload either way
      .addMatcher(
        isAnyOf(
          ...eventMutations.flatMap((thunk) => [
            thunk.fulfilled,
            thunk.rejected,
          ]),
        ),
        (state) => {
          state.stale = true;
        },
      );
  },
});

/** Action: the organizer's list and counts are out of date (the dashboard reloads). */
export const managedEventsInvalidated =
  managedEventsSlice.actions.managedEventsInvalidated;

// ── Selectors ────────────────────────────────────────────────

/**
 * @param {Object} state the Redux state
 * @returns {Object} the whole organizer list: items, page, totalPages, total,
 *   counts, status, error, stale
 */
export const selectManagedEvents = (state) => state.managedEvents;

/**
 * Only a load with nothing to show yet needs a spinner; reloads keep the old
 * rows until the new ones arrive.
 * @param {Object} state the Redux state
 * @returns {boolean}
 */
export const selectManagedEventsLoading = ({ managedEvents }) =>
  managedEvents.status === "idle" ||
  (managedEvents.status === "loading" && managedEvents.items.length === 0);

export default managedEventsSlice.reducer;
