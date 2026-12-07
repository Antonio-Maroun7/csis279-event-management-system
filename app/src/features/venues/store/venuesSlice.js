import {
  createAsyncThunk,
  createSelector,
  createSlice,
} from "@reduxjs/toolkit";
import forSession from "../../../shared/api/forSession";
import { sessionEnded } from "../../auth/store/authSlice";
import * as venueService from "../services/venueService";

/**
 * The venues cache. The admin page filters (search, city) on the server, so
 * the list always belongs to the filter of the last request (`filterKey`);
 * dispatch fetchVenues() with no filter to get every venue (event form).
 *
 * state.venues = {
 *   items: [{ id, name, address, city, maxCapacity, eventCount, createdAt, updatedAt }],
 *   status: "idle" | "loading" | "succeeded" | "failed",
 *   error: string | null,
 *   requestId: the fetch whose answer we are waiting for | null,
 *   filterKey: JSON of the filter of the last fetch,
 *   cities: ["Beirut", ...] (for the city filter),
 *   citiesStatus: "idle" | "loading" | "succeeded" | "failed"
 * }
 */

/**
 * Turns a filter into a stable string, ignoring empty values.
 * @param {{ search?: string, city?: string }} [filter]
 * @returns {string} e.g. '{"city":"Beirut"}'
 */
const toFilterKey = (filter = {}) =>
  JSON.stringify({
    ...(filter.search && { search: filter.search }),
    ...(filter.city && { city: filter.city }),
  });

/**
 * Loads the venues matching a filter. Skipped only while a load with the same
 * filter is running; otherwise it refreshes the list.
 * @param {{ search?: string, city?: string }} [filter]
 * @returns {Function} a thunk resolving to the venues array
 */
export const fetchVenues = createAsyncThunk(
  "venues/fetchAll",
  (filter = {}) =>
    forSession(() => venueService.getVenues(JSON.parse(toFilterKey(filter)))),
  {
    condition: (filter, { getState }) => {
      const { status, filterKey } = getState().venues;
      return !(status === "loading" && filterKey === toFilterKey(filter));
    },
  },
);

/**
 * Loads the cities that have a venue (the city filter's options).
 * @returns {Function} a thunk resolving to the cities array
 */
export const fetchVenueCities = createAsyncThunk(
  "venues/fetchCities",
  () => forSession(() => venueService.getVenueCities()),
  {
    condition: (_, { getState }) =>
      getState().venues.citiesStatus !== "loading",
  },
);

/**
 * Creates a venue.
 * @param {{ name: string, address: string, city: string, maxCapacity: number }} venue
 * @returns {Function} a thunk resolving to the new venue (use .unwrap() to catch the API's message)
 */
export const createVenue = createAsyncThunk("venues/create", (venue) =>
  forSession(() => venueService.createVenue(venue)),
);

/**
 * Updates a venue (the DB refuses a maxCapacity below an event's capacity).
 * @param {{ id: number, venue: { name: string, address: string, city: string, maxCapacity: number } }} arg
 * @returns {Function} a thunk resolving to the updated venue
 */
export const updateVenue = createAsyncThunk("venues/update", ({ id, venue }) =>
  forSession(() => venueService.updateVenue(id, venue)),
);

/**
 * Deletes a venue (the DB refuses while events are held there).
 * @param {number} id
 * @returns {Function} a thunk resolving to true
 */
export const deleteVenue = createAsyncThunk("venues/delete", (id) =>
  forSession(() => venueService.deleteVenue(id)),
);

const initialState = {
  items: [],
  status: "idle",
  error: null,
  requestId: null,
  filterKey: null,
  cities: [],
  citiesStatus: "idle",
};

const venuesSlice = createSlice({
  name: "venues",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchVenues.pending, (state, action) => {
        state.status = "loading";
        state.error = null;
        state.requestId = action.meta.requestId;
        state.filterKey = toFilterKey(action.meta.arg);
      })
      .addCase(fetchVenues.fulfilled, (state, action) => {
        // an answer we are no longer waiting for (newer filter, or logged out)
        if (state.requestId !== action.meta.requestId) {
          return;
        }
        state.status = "succeeded";
        state.items = action.payload;
      })
      .addCase(fetchVenues.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) {
          return;
        }
        state.status = "failed";
        state.error = action.error.message;
      })
      .addCase(fetchVenueCities.pending, (state) => {
        state.citiesStatus = "loading";
      })
      .addCase(fetchVenueCities.fulfilled, (state, action) => {
        state.citiesStatus = "succeeded";
        state.cities = action.payload;
      })
      .addCase(fetchVenueCities.rejected, (state) => {
        state.citiesStatus = "failed";
      })
      .addCase(updateVenue.fulfilled, (state, action) => {
        const index = state.items.findIndex(
          (venue) => venue.id === action.payload.id,
        );
        if (index !== -1) {
          state.items[index] = action.payload;
        }
      })
      .addCase(deleteVenue.fulfilled, (state, action) => {
        state.items = state.items.filter(
          (venue) => venue.id !== action.meta.arg,
        );
      })
      .addCase(sessionEnded, () => initialState);
  },
});

// ── Selectors ───────────────────────────────────────────────────────────

/**
 * @param {Object} state the Redux state
 * @returns {Array} the venues of the last fetch
 */
export const selectVenues = (state) => state.venues.items;

/**
 * @param {Object} state the Redux state
 * @returns {"idle"|"loading"|"succeeded"|"failed"} the status of the last load
 */
export const selectVenuesStatus = (state) => state.venues.status;

/**
 * @param {Object} state the Redux state
 * @returns {string|null} the message of the last failed load
 */
export const selectVenuesError = (state) => state.venues.error;

/**
 * Only the first load shows a spinner; later ones refresh the list in the background.
 * @param {Object} state the Redux state
 * @returns {boolean} true while there is nothing to show yet
 */
export const selectVenuesLoading = ({ venues }) =>
  venues.status === "idle" ||
  (venues.status === "loading" && venues.items.length === 0);

/**
 * @param {Object} state the Redux state
 * @returns {string[]} the cities that have a venue, sorted
 */
export const selectVenueCities = (state) => state.venues.cities;

/**
 * Derived data: the venues as { value, label } options for a dropdown,
 * recomputed only when the venues change.
 * @returns {Array<{ value: number, label: string, maxCapacity: number }>}
 */
export const selectVenueOptions = createSelector([selectVenues], (venues) =>
  venues.map((venue) => ({
    value: venue.id,
    label: `${venue.name} - ${venue.city}`,
    maxCapacity: venue.maxCapacity,
  })),
);

export default venuesSlice.reducer;
