import {
  createAsyncThunk,
  createSelector,
  createSlice,
} from "@reduxjs/toolkit";
import forSession from "../../../shared/api/forSession";
import { sessionEnded } from "../../auth/store/authSlice";
import * as roleService from "../services/roleService";

/**
 * Roles and the permissions they can be given. Shared by the admin roles page
 * and the users page (role filter and role multi-select), so they are loaded
 * once and kept here.
 *
 * state.roles = {
 *   items: [{ id, name, description, isDefault, isSystem, userCount, permissions: ["users:read", ...] }],
 *   status: "idle" | "loading" | "succeeded" | "failed",
 *   error: string | null, errorCode: string | null,
 *   requestId: the roles request we are waiting for,
 *   permissions: { items: [{ id, code, description }], status, error, requestId }
 * }
 */

/**
 * Loads every role. Runs again in the background when a page opens, and with
 * `{ force: true }` after something changed the user counts.
 * @param {{ force?: boolean }} [options]
 * @returns the thunk action; resolves to the roles
 */
export const fetchRoles = createAsyncThunk(
  "roles/fetchAll",
  () => forSession(() => roleService.getRoles()),
  {
    // returning false cancels the thunk: no second request while one is running
    condition: (options, { getState }) =>
      Boolean(options?.force) || getState().roles.status !== "loading",
  },
);

/**
 * Loads the permission list. It only changes with a migration, so it is
 * loaded once per session.
 * @returns the thunk action; resolves to the permissions
 */
export const fetchPermissions = createAsyncThunk(
  "roles/fetchPermissions",
  () => forSession(() => roleService.getPermissions()),
  {
    condition: (_, { getState }) =>
      !["loading", "succeeded"].includes(getState().roles.permissions.status),
  },
);

/**
 * Creates a role.
 * @param {{ name: string, description?: string, isDefault?: boolean, permissions: string[] }} role
 * @returns the thunk action; resolves to the new role
 */
export const createRole = createAsyncThunk("roles/create", (role) =>
  forSession(() => roleService.createRole(role)),
);

/**
 * Updates a role (a thunk takes one argument, so the values go in an object).
 * @param {{ id: number, role: Object }} arg
 * @returns the thunk action; resolves to the updated role
 */
export const updateRole = createAsyncThunk("roles/update", ({ id, role }) =>
  forSession(() => roleService.updateRole(id, role)),
);

/**
 * Deletes a role.
 * @param {number} id
 * @returns the thunk action
 */
export const deleteRole = createAsyncThunk("roles/delete", (id) =>
  forSession(() => roleService.deleteRole(id)),
);

const initialState = {
  items: [],
  status: "idle",
  error: null,
  errorCode: null,
  requestId: null,
  permissions: { items: [], status: "idle", error: null, requestId: null },
};

const rolesSlice = createSlice({
  name: "roles",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchRoles.pending, (state, action) => {
        state.status = "loading";
        state.error = null;
        state.errorCode = null;
        state.requestId = action.meta.requestId;
      })
      .addCase(fetchRoles.fulfilled, (state, action) => {
        // only the latest request may write (an older answer is ignored)
        if (state.requestId !== action.meta.requestId) return;
        state.status = "succeeded";
        state.items = action.payload;
      })
      .addCase(fetchRoles.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.status = "failed";
        state.error = action.error.message;
        state.errorCode = action.error.code ?? null;
      })
      .addCase(fetchPermissions.pending, (state, action) => {
        state.permissions.status = "loading";
        state.permissions.error = null;
        state.permissions.requestId = action.meta.requestId;
      })
      .addCase(fetchPermissions.fulfilled, (state, action) => {
        if (state.permissions.requestId !== action.meta.requestId) return;
        state.permissions.status = "succeeded";
        state.permissions.items = action.payload;
      })
      .addCase(fetchPermissions.rejected, (state, action) => {
        if (state.permissions.requestId !== action.meta.requestId) return;
        state.permissions.status = "failed";
        state.permissions.error = action.error.message;
      })
      .addCase(createRole.fulfilled, (state, action) => {
        state.items.push(action.payload);
      })
      .addCase(updateRole.fulfilled, (state, action) => {
        const index = state.items.findIndex(
          (role) => role.id === action.payload.id,
        );
        if (index !== -1) state.items[index] = action.payload;
      })
      .addCase(deleteRole.fulfilled, (state, action) => {
        // meta.arg is what the thunk was called with: the id
        state.items = state.items.filter((role) => role.id !== action.meta.arg);
      })
      .addCase(sessionEnded, () => initialState);
  },
});

// ── Selectors ────────────────────────────────────────────────

/**
 * @param {Object} state the Redux state
 * @returns {Array<Object>} every loaded role
 */
export const selectRoles = (state) => state.roles.items;

/**
 * @param {Object} state the Redux state
 * @returns {string|null} the message of the last failed roles request
 */
export const selectRolesError = (state) => state.roles.error;

/**
 * @param {Object} state the Redux state
 * @returns {string|null} its error code (FORBIDDEN, NOT_FOUND...)
 */
export const selectRolesErrorCode = (state) => state.roles.errorCode;

/**
 * Only the first load shows a spinner; later ones refresh in the background.
 * @param {Object} state the Redux state
 * @returns {boolean}
 */
export const selectRolesLoading = ({ roles }) =>
  roles.status === "idle" ||
  (roles.status === "loading" && roles.items.length === 0);

/**
 * @param {Object} state the Redux state
 * @returns {Array<{ id: number, code: string, description: string|null }>}
 */
export const selectPermissions = (state) => state.roles.permissions.items;

/**
 * @param {Object} state the Redux state
 * @returns {string|null} the message of the last failed permissions request
 */
export const selectPermissionsError = (state) => state.roles.permissions.error;

/**
 * @param {Object} state the Redux state
 * @returns {boolean} true until the permissions arrived (or failed)
 */
export const selectPermissionsLoading = (state) =>
  ["idle", "loading"].includes(state.roles.permissions.status);

/**
 * The permissions grouped by resource, for the checkboxes of the role form:
 * "users:read" and "users:create" both go under "users".
 * Recomputed only when the permission list changes.
 * @returns {Array<{ resource: string, permissions: Array<{ id: number, code: string, description: string|null, action: string }> }>}
 */
export const selectPermissionGroups = createSelector(
  [selectPermissions],
  (permissions) => {
    const groups = new Map();
    permissions.forEach((permission) => {
      const [resource, action] = permission.code.split(":");
      if (!groups.has(resource)) groups.set(resource, []);
      groups.get(resource).push({ ...permission, action });
    });
    return [...groups].map(([resource, items]) => ({
      resource,
      permissions: items,
    }));
  },
);

export default rolesSlice.reducer;
