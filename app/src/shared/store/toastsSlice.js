import { createSlice, nanoid } from "@reduxjs/toolkit";
import { sessionEnded } from "../../features/auth/store/authSlice";

// the message shown when the session ends, by reason
const SESSION_END_TOASTS = {
  logout: { message: "You signed out. See you soon!", variant: "info" },
  expired: {
    message: "Your session expired. Please sign in again.",
    variant: "warning",
  },
  unreachable: {
    message: "Cannot reach the server. Is the API running?",
    variant: "danger",
  },
};

/**
 * Short messages shown at the bottom right ("Event published", "You signed out"...).
 * state.toasts = [{ id, message, variant: "success" | "info" | "warning" | "danger" }]
 *
 * Not to be confused with the user's notifications (the bell): those are
 * stored by the API; toasts only live in this browser tab.
 */
const toastsSlice = createSlice({
  name: "toasts",
  initialState: [],
  reducers: {
    toastAdded: {
      reducer: (state, action) => {
        state.push(action.payload);
      },
      // reducers must be pure, so the random id is made here, before the reducer runs
      prepare: (message, variant = "success") => ({
        payload: { id: nanoid(), message, variant },
      }),
    },
    toastDismissed: (state, action) =>
      state.filter((toast) => toast.id !== action.payload),
  },
  // actions that belong to other slices
  extraReducers: (builder) => {
    builder.addCase(sessionEnded, (_state, action) => {
      // the previous user's messages go away; only the reason stays
      const toast = SESSION_END_TOASTS[action.payload];
      return toast ? [{ id: `session-${action.payload}`, ...toast }] : [];
    });
  },
});

/**
 * Action: shows a toast. Call it as toastAdded(message, variant), variant
 * "success" (default) | "info" | "warning" | "danger".
 */
export const toastAdded = toastsSlice.actions.toastAdded;

/** Action: removes a toast. payload: its id. */
export const toastDismissed = toastsSlice.actions.toastDismissed;

/**
 * @param {Object} state the Redux state
 * @returns {Array<{ id: string, message: string, variant: string }>} the toasts on screen
 */
export const selectToasts = (state) => state.toasts;

export default toastsSlice.reducer;
