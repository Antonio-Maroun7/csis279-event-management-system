import { createSelector, createSlice } from "@reduxjs/toolkit";
import {
  getToken,
  isTokenRemembered,
  setToken,
} from "../../../shared/api/tokenStorage";
import { getMainRole } from "../../../shared/config/roles";
import * as userService from "../../users/services/userService";
import * as authService from "../services/authServices";

/**
 * The session: who is logged in, whether the saved token is still being
 * checked, and the half-finished login of a 2FA account.
 *
 * state.auth = {
 *   user: { id, firstName, lastName, email, twoFactorEnabled, createdAt,
 *           roles: [{ id, name }], permissions: ["events:create", ...] } | null,
 *   loading: true while the saved token is checked after a page refresh,
 *   pendingTwoFactor: { twoFactorToken, remember } | null
 * }
 */
const authSlice = createSlice({
  name: "auth",
  // a function: the token is read when the store is created, not when this file loads
  initialState: () => ({
    user: null,
    // only wait for the API when there is a saved token to check
    loading: Boolean(getToken()),
    pendingTwoFactor: null,
  }),
  reducers: {
    sessionStarted: (state, action) => {
      state.user = action.payload;
      state.loading = false;
      state.pendingTwoFactor = null;
    },
    sessionEnded: {
      reducer: (state) => {
        state.user = null;
        state.loading = false;
        state.pendingTwoFactor = null;
      },
      // why it ended, for the toast: "logout" | "expired" | "unreachable"
      prepare: (reason = "logout") => ({ payload: reason }),
    },
    // after the profile or the 2FA status changed: every page shows the new data
    userUpdated: (state, action) => {
      if (state.user) {
        Object.assign(state.user, action.payload);
      }
    },
    twoFactorRequired: (state, action) => {
      state.pendingTwoFactor = action.payload;
    },
    twoFactorCancelled: (state) => {
      state.pendingTwoFactor = null;
    },
  },
});

/** Action: a session starts (login, 2FA, register, refresh). payload: the session user. */
export const sessionStarted = authSlice.actions.sessionStarted;

/**
 * Action: the session ends; EVERY slice resets on it.
 * Call it as sessionEnded(reason): "logout" | "expired" | "unreachable" | "switched".
 */
export const sessionEnded = authSlice.actions.sessionEnded;

/** Action: some fields of the session user changed (name, 2FA). payload: the new values. */
export const userUpdated = authSlice.actions.userUpdated;

/** Action: login needs the 2FA step. payload: { twoFactorToken, remember }. */
export const twoFactorRequired = authSlice.actions.twoFactorRequired;

/** Action: "Back to sign in" on the 2FA page: forgets the half-finished login. */
export const twoFactorCancelled = authSlice.actions.twoFactorCancelled;

// ── Selectors ────────────────────────────────────────────────

/**
 * @param {Object} state the Redux state
 * @returns {Object|null} the user as the API sent it (no `role`)
 */
const selectSessionUser = (state) => state.auth.user;

/**
 * The logged-in user, plus `role`: the main role ("admin", "organizer" or
 * "attendee") that decides the layout and the home page.
 * createSelector keeps the same object while state.auth.user doesn't change,
 * so components don't re-render for nothing.
 */
export const selectUser = createSelector([selectSessionUser], (user) =>
  user ? { ...user, role: getMainRole(user.roles) } : null,
);
/**
 * @param {Object} state the Redux state
 * @returns {boolean} true while the saved token is checked after a refresh
 */
export const selectAuthLoading = (state) => state.auth.loading;

/**
 * @param {Object} state the Redux state
 * @returns {{ twoFactorToken: string, remember: boolean }|null} the half-finished 2FA login
 */
export const selectPendingTwoFactor = (state) => state.auth.pendingTwoFactor;

// ── Thunks: functions that receive dispatch, so they can do async work first ──

/**
 * The end of step 1, shared by the password and the face sign-in: remember
 * the 2FA step, or save the token and start the session.
 * @param {Function} dispatch the store's dispatch
 * @param {{ requiresTwoFactor: boolean, twoFactorToken?: string, token?: string, user?: Object }} result
 *   what login / loginWithFace answered
 * @param {boolean} remember keep the session after the browser is closed
 * @returns {{ requiresTwoFactor: boolean }} true: go to the 2FA page
 */
const finishFirstFactor = (dispatch, result, remember) => {
  if (result.requiresTwoFactor) {
    dispatch(
      twoFactorRequired({ twoFactorToken: result.twoFactorToken, remember }),
    );
    return { requiresTwoFactor: true };
  }

  setToken(result.token, remember);
  dispatch(sessionStarted(result.user));
  return { requiresTwoFactor: false };
};

/**
 * Step 1 of the login.
 * @param {string} email
 * @param {string} password
 * @param {boolean} [remember] keep the session after the browser is closed
 * @returns {Function} a thunk; dispatching it resolves to { requiresTwoFactor }
 *   (true: go to the 2FA page)
 * @throws {ApiError} UNAUTHENTICATED (wrong email or password), TOO_MANY_REQUESTS
 *   ("Too many failed sign-in attempts. Please try again in N minutes.")
 */
export const login =
  (email, password, remember = true) =>
  async (dispatch) =>
    finishFirstFactor(
      dispatch,
      await authService.login(email, password),
      remember,
    );

/**
 * Starts a face sign-in: asks the API which way to turn the head.
 * Changes nothing in the store.
 * @returns {Function} a thunk resolving to { challengeToken, direction, expiresInSeconds }
 */
export const startFaceLogin = () => () => authService.faceLoginChallenge();

/**
 * Step 1 with the face instead of the password; it ends exactly like login.
 * @param {{ email: string, challengeToken: string, frontImage: string, turnedImage: string }} input
 * @param {boolean} [remember] keep the session after the browser is closed
 * @returns {Function} a thunk; dispatching it resolves to { requiresTwoFactor }
 * @throws {ApiError} UNAUTHENTICATED "Face sign-in failed. Try again or use your password.",
 *   BAD_REQUEST (photo problem), TOO_MANY_REQUESTS, SERVICE_UNAVAILABLE
 */
export const loginWithFace =
  (input, remember = true) =>
  async (dispatch) =>
    finishFirstFactor(
      dispatch,
      await authService.loginWithFace(input),
      remember,
    );

/**
 * Step 2 of the login (2FA accounts only): checks the 6-digit or backup code.
 * @param {string} code
 * @returns {Function} a thunk; dispatching it resolves to
 *   { usedBackupCode, backupCodesLeft }
 * @throws {Error} when the login was not started (page refreshed) or the code is wrong
 */
export const verifyTwoFactor = (code) => async (dispatch, getState) => {
  const pending = selectPendingTwoFactor(getState());
  if (!pending) {
    throw new Error("Your sign-in session expired. Please sign in again.");
  }

  const result = await authService.verifyTwoFactorLogin(
    pending.twoFactorToken,
    code,
  );
  setToken(result.token, pending.remember);
  dispatch(sessionStarted(result.user));
  return {
    usedBackupCode: result.usedBackupCode,
    backupCodesLeft: result.backupCodesLeft,
  };
};

/**
 * "Back to sign in" on the 2FA page.
 * @returns the action that forgets the half-finished login
 */
export const cancelTwoFactor = () => twoFactorCancelled();

/**
 * Creates an account (attendee by default); the API logs the new user in.
 * @param {{ firstName: string, lastName: string, email: string, password: string }} data
 * @returns {Function} a thunk; dispatching it resolves to the new user
 */
export const register = (data) => async (dispatch) => {
  const result = await authService.register(data);
  setToken(result.token);
  dispatch(sessionStarted(result.user));
  return result.user;
};

/**
 * Forgets the token and the user; every slice resets on sessionEnded.
 * @returns {Function} a thunk
 */
export const logout = () => (dispatch) => {
  setToken(null);
  dispatch(sessionEnded("logout"));
};

/**
 * @param {Object} changes the new values, e.g. { firstName: "Toni" }
 * @returns the action that updates the session user
 */
export const updateUser = (changes) => userUpdated(changes);

/**
 * Changes the password. The API invalidates the old token and answers with a
 * new one: it is saved in the same storage as the old one (so "remember me"
 * is kept) and the session restarts with the user it returns.
 * @param {{ currentPassword: string, newPassword: string }} input
 * @returns {Function} a thunk
 * @throws {ApiError} e.g. BAD_REQUEST (wrong current password), TOO_MANY_REQUESTS
 */
export const changePassword = (input) => async (dispatch) => {
  const remember = isTokenRemembered();
  const { token, user } = await userService.changeMyPassword(input);
  setToken(token, remember);
  dispatch(sessionStarted(user));
};

/**
 * Reloads the user's profile, roles and permissions (e.g. after an admin changed them).
 * @returns {Function} a thunk
 */
export const refreshUser = () => async (dispatch) => {
  const token = getToken();
  const user = await authService.getCurrentUser();

  // the user may have logged out (or someone else logged in) while we waited
  if (getToken() === token) {
    dispatch(sessionStarted(user));
  }
};

/**
 * Restores the session after a page refresh (called once in main.jsx).
 * A refused token is removed by graphqlFetch, which also fires
 * SESSION_EXPIRED_EVENT; when the server can't be reached, the token is kept
 * so the next refresh tries again.
 * @returns {Function} a thunk
 */
export const restoreSession = () => async (dispatch) => {
  const token = getToken();
  if (!token) {
    return;
  }

  try {
    await dispatch(refreshUser());
  } catch {
    // still the same token: the server is down or answered something unexpected
    if (getToken() === token) {
      dispatch(sessionEnded("unreachable"));
    }
  }
};

export default authSlice.reducer;
