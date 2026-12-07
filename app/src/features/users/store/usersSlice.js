import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import forSession from "../../../shared/api/forSession";
import { sessionEnded } from "../../auth/store/authSlice";
import * as userService from "../services/userService";

/**
 * The page of users shown by the admin users page.
 *
 * state.users = {
 *   items: [{ id, firstName, lastName, email, twoFactorEnabled, createdAt, roles: [{ id, name }] }],
 *   page, limit, total, totalPages: the paging answer of the API,
 *   status: "idle" | "loading" | "succeeded" | "failed",
 *   error: string | null, errorCode: string | null,
 *   requestId: the request we are waiting for,
 *   filterKey: the filter of that request (JSON)
 * }
 */

/**
 * Loads one page of users.
 * @param {{ filter: { search?: string, roleId?: number, page?: number, limit?: number }, force?: boolean }} arg
 *   `force` loads again even if the same page is already loading
 * @returns the thunk action; resolves to the page of users
 */
export const fetchUsers = createAsyncThunk(
  "users/fetchPage",
  ({ filter }) => forSession(() => userService.getUsers(filter)),
  {
    // returning false cancels the thunk: don't repeat the request that is already running
    condition: ({ filter, force }, { getState }) => {
      const { status, filterKey } = getState().users;
      return (
        Boolean(force) ||
        status !== "loading" ||
        filterKey !== JSON.stringify(filter)
      );
    },
  },
);

/**
 * Creates a user (the list is reloaded by the page afterwards).
 * @param {{ firstName: string, lastName: string, email: string, password: string }} input
 * @returns the thunk action; resolves to the new user
 */
export const createUser = createAsyncThunk("users/create", (input) =>
  forSession(() => userService.createUser(input)),
);

/**
 * Edits the name and email of a user.
 * @param {{ id: number, input: { firstName: string, lastName: string, email: string } }} arg
 * @returns the thunk action; resolves to the updated user
 */
export const updateUser = createAsyncThunk("users/update", ({ id, input }) =>
  forSession(() => userService.updateUser(id, input)),
);

/**
 * Deletes a user.
 * @param {number} id
 * @returns the thunk action
 */
export const deleteUser = createAsyncThunk("users/delete", (id) =>
  forSession(() => userService.deleteUser(id)),
);

/**
 * Replaces the roles of a user.
 * @param {{ id: number, roleIds: number[] }} arg
 * @returns the thunk action; resolves to the user with the new roles
 */
export const updateUserRoles = createAsyncThunk(
  "users/updateRoles",
  ({ id, roleIds }) =>
    forSession(() => userService.updateUserRoles(id, roleIds)),
);

/**
 * Turns off the two-factor authentication of a user (admin).
 * @param {number} id
 * @returns the thunk action; resolves to the updated user
 */
export const resetUserTwoFactor = createAsyncThunk(
  "users/resetTwoFactor",
  (id) => forSession(() => userService.resetUserTwoFactor(id)),
);

const initialState = {
  items: [],
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 1,
  status: "idle",
  error: null,
  errorCode: null,
  requestId: null,
  filterKey: null,
};

/**
 * Puts an updated user in its place in the list.
 * @param {Object} state the slice state
 * @param {{ payload: Object }} action a fulfilled action that carries the user
 */
const replaceUser = (state, action) => {
  const index = state.items.findIndex((user) => user.id === action.payload.id);
  if (index !== -1) state.items[index] = action.payload;
};

const usersSlice = createSlice({
  name: "users",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchUsers.pending, (state, action) => {
        state.status = "loading";
        state.error = null;
        state.errorCode = null;
        state.requestId = action.meta.requestId;
        state.filterKey = JSON.stringify(action.meta.arg.filter);
      })
      .addCase(fetchUsers.fulfilled, (state, action) => {
        // only the latest request may write (an older answer is ignored)
        if (state.requestId !== action.meta.requestId) return;
        const { items, page, limit, total, totalPages } = action.payload;
        Object.assign(state, {
          items,
          page,
          limit,
          total,
          totalPages,
          status: "succeeded",
        });
      })
      .addCase(fetchUsers.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.status = "failed";
        state.error = action.error.message;
        state.errorCode = action.error.code ?? null;
      })
      .addCase(updateUser.fulfilled, replaceUser)
      .addCase(updateUserRoles.fulfilled, replaceUser)
      .addCase(resetUserTwoFactor.fulfilled, replaceUser)
      .addCase(deleteUser.fulfilled, (state, action) => {
        // meta.arg is what the thunk was called with: the id
        state.items = state.items.filter((user) => user.id !== action.meta.arg);
        state.total = Math.max(0, state.total - 1);
      })
      .addCase(sessionEnded, () => initialState);
  },
});

// ── Selectors ────────────────────────────────────────────────

/**
 * @param {Object} state the Redux state
 * @returns {Object} the loaded page: { items, page, limit, total, totalPages }
 */
export const selectUsersPage = (state) => state.users;

/**
 * @param {Object} state the Redux state
 * @returns {string|null} the message of the last failed request
 */
export const selectUsersError = (state) => state.users.error;

/**
 * @param {Object} state the Redux state
 * @returns {string|null} its error code (FORBIDDEN, NOT_FOUND...)
 */
export const selectUsersErrorCode = (state) => state.users.errorCode;

/**
 * Spinner only while there is nothing to show yet; a reload keeps the old rows.
 * @param {Object} state the Redux state
 * @returns {boolean}
 */
export const selectUsersLoading = ({ users }) =>
  users.status === "idle" ||
  (users.status === "loading" && users.items.length === 0);

export default usersSlice.reducer;
