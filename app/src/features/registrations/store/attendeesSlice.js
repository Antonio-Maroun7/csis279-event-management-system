import { createAsyncThunk, createSlice, isAnyOf } from "@reduxjs/toolkit";
import forSession from "../../../shared/api/forSession";
import { sessionEnded } from "../../auth/store/authSlice";
import * as registrationService from "../services/registrationService";
import { checkInByFace } from "../../faceRecognition/store/faceSlice";
import { registrationsInvalidated } from "./registrationsSlice";

// a cached answer is reused for this long; after it, the next visit reloads
const FRESH_FOR_MS = 15_000;

const EMPTY_STATS = {
  capacity: 0,
  registered: 0,
  checkedIn: 0,
  checkInRate: 0,
};

/**
 * The attendees of ONE event (the organizer's check-in page).
 *
 * state.attendees = {
 *   eventId, items, page, limit, total, totalPages,
 *   stats: { capacity, registered, checkedIn, checkInRate },
 *   key: JSON of the event id and filter the items belong to,
 *   status: "idle" | "loading" | "succeeded" | "failed",
 *   error, errorCode (FORBIDDEN / NOT_FOUND show an empty state),
 *   requestId, stale, fetchedAt,
 *   checkingIn: true while a check-in request runs
 * }
 */
const emptyState = () => ({
  eventId: null,
  items: [],
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 1,
  stats: EMPTY_STATS,
  key: null,
  status: "idle",
  error: null,
  errorCode: null,
  requestId: null,
  stale: false,
  fetchedAt: 0,
  checkingIn: false,
});

/**
 * Turns an event id and a filter into a stable string, ignoring empty values.
 * @param {number} eventId
 * @param {Object} [filter]
 * @returns {string}
 */
const toKey = (eventId, filter = {}) =>
  JSON.stringify({
    eventId,
    ...Object.fromEntries(
      Object.entries(filter).filter(
        ([, value]) => value !== "" && value != null,
      ),
    ),
  });

/**
 * Loads one page of an event's attendees with the check-in numbers. Skipped
 * while the same request is loading, or when its answer is still fresh.
 * @param {{ eventId: number, filter?: { search?: string, checkedIn?: boolean, page?: number, limit?: number } }} arg
 * @returns {Function} a thunk resolving to the page, its stats and fetchedAt
 */
export const fetchAttendees = createAsyncThunk(
  "attendees/fetch",
  async ({ eventId, filter }) => {
    const page = await forSession(() =>
      registrationService.getEventAttendees(eventId, filter),
    );
    return { ...page, fetchedAt: Date.now() };
  },
  {
    condition: ({ eventId, filter }, { getState }) => {
      const { status, key, stale, fetchedAt } = getState().attendees;
      if (key !== toKey(eventId, filter)) return true;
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
 * Checks a ticket in. Whatever the answer the list is marked stale: after a
 * CONFLICT ("already checked in") the rows shown were out of date.
 * @param {{ eventId: number, ticketCode: string }} arg the code is trimmed and uppercased
 * @returns {Function} a thunk resolving to { message, registration } (use
 *   .unwrap() to catch the CONFLICT / NOT_FOUND message)
 */
export const checkInTicket = createAsyncThunk(
  "attendees/checkIn",
  ({ eventId, ticketCode }) =>
    forSession(() => registrationService.checkInTicket(eventId, ticketCode)),
);

const attendeesSlice = createSlice({
  name: "attendees",
  initialState: emptyState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchAttendees.pending, (state, action) => {
        const { eventId, filter } = action.meta.arg;
        const key = toKey(eventId, filter);
        // another event, search or page: the old rows would be wrong (the
        // numbers of the same event stay until the new ones arrive)
        if (state.key !== key) {
          const { checkingIn, stats } = state;
          Object.assign(state, emptyState(), {
            key,
            eventId,
            checkingIn,
            stats: state.eventId === eventId ? stats : EMPTY_STATS,
          });
        }
        state.status = "loading";
        state.error = null;
        state.errorCode = null;
        state.stale = false;
        state.requestId = action.meta.requestId;
      })
      .addCase(fetchAttendees.fulfilled, (state, action) => {
        // only the latest request may write (search runs while typing)
        if (state.requestId !== action.meta.requestId) return;
        const { items, page, limit, total, totalPages, stats, fetchedAt } =
          action.payload;
        Object.assign(state, {
          items,
          page,
          limit,
          total,
          totalPages,
          stats,
          fetchedAt,
          status: "succeeded",
        });
      })
      .addCase(fetchAttendees.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.status = "failed";
        state.error = action.error.message;
        state.errorCode = action.error.code ?? null;
      })
      .addCase(checkInTicket.pending, (state) => {
        state.checkingIn = true;
      })
      .addCase(checkInTicket.fulfilled, (state) => {
        state.checkingIn = false;
        state.stale = true;
      })
      .addCase(checkInTicket.rejected, (state) => {
        state.checkingIn = false;
        state.stale = true;
      })
      // registrations changed somewhere (live notification): reload
      .addCase(registrationsInvalidated, (state) => {
        state.stale = true;
      })
      .addCase(sessionEnded, emptyState)
      // a check-in by face at the door (faceRecognition): the numbers changed
      .addMatcher(
        isAnyOf(checkInByFace.fulfilled, checkInByFace.rejected),
        (state) => {
          state.stale = true;
        },
      );
  },
});

// ── Selectors ────────────────────────────────────────────────

/**
 * @param {Object} state the Redux state
 * @returns {Object} the attendees page: items, page, totalPages, total, stats,
 *   status, error, errorCode, stale, checkingIn
 */
export const selectAttendees = (state) => state.attendees;

/**
 * Only a load with nothing to show yet needs a spinner; reloads (after a
 * check-in) keep the old rows until the new ones arrive.
 * @param {Object} state the Redux state
 * @returns {boolean}
 */
export const selectAttendeesLoading = ({ attendees }) =>
  attendees.status === "idle" ||
  (attendees.status === "loading" && attendees.items.length === 0);

export default attendeesSlice.reducer;
