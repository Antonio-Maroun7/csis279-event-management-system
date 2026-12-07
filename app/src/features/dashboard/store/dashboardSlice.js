import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import forSession from "../../../shared/api/forSession";
import { sessionEnded } from "../../auth/store/authSlice";
import * as dashboardService from "../services/dashboardService";

/** How long the numbers are reused (ms): they change slowly, a visit within 3 minutes reuses them. */
export const FRESH_FOR_MS = 3 * 60_000;

/**
 * The admin dashboard.
 *
 * state.dashboard = {
 *   data: the AdminDashboard of the API | null,
 *   status: "idle" | "loading" | "succeeded" | "failed",
 *   error, errorCode (FORBIDDEN without dashboard:read),
 *   requestId: the load whose answer we are waiting for,
 *   fetchedAt: when the data arrived (ms)
 * }
 */
const initialState = {
  data: null,
  status: "idle",
  error: null,
  errorCode: null,
  requestId: null,
  fetchedAt: 0,
};

/**
 * Loads the statistics. Skipped while loading, and while the last answer is
 * fresh, unless `force` (the Refresh button).
 * @param {{ force?: boolean }} [arg]
 * @returns {Function} a thunk resolving to { data, fetchedAt }
 */
export const fetchAdminDashboard = createAsyncThunk(
  "dashboard/fetch",
  async () => {
    const data = await forSession(() => dashboardService.getAdminDashboard());
    return { data, fetchedAt: Date.now() };
  },
  {
    condition: ({ force = false } = {}, { getState }) => {
      const { status, fetchedAt } = getState().dashboard;
      if (status === "loading") return false;
      if (force) return true;
      return !(status === "succeeded" && Date.now() - fetchedAt < FRESH_FOR_MS);
    },
  },
);

const dashboardSlice = createSlice({
  name: "dashboard",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchAdminDashboard.pending, (state, action) => {
        state.status = "loading";
        state.error = null;
        state.errorCode = null;
        state.requestId = action.meta.requestId;
      })
      .addCase(fetchAdminDashboard.fulfilled, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.status = "succeeded";
        state.data = action.payload.data;
        state.fetchedAt = action.payload.fetchedAt;
      })
      .addCase(fetchAdminDashboard.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.status = "failed";
        state.error = action.error.message;
        state.errorCode = action.error.code ?? null;
      })
      // platform numbers belong to the admin who loaded them
      .addCase(sessionEnded, () => initialState);
  },
});

// ── Selectors ────────────────────────────────────────────────

/**
 * @param {Object} state the Redux state
 * @returns {Object} the dashboard state: data, status, error, errorCode, fetchedAt
 */
export const selectDashboard = (state) => state.dashboard;

/**
 * @param {Object} state the Redux state
 * @returns {boolean} true while there is nothing to show yet (first load)
 */
export const selectDashboardLoading = ({ dashboard }) =>
  !dashboard.data && dashboard.status !== "failed";

export default dashboardSlice.reducer;
