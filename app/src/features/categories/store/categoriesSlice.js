import {
  createAsyncThunk,
  createSelector,
  createSlice,
} from "@reduxjs/toolkit";
import forSession from "../../../shared/api/forSession";
import { sessionEnded } from "../../auth/store/authSlice";
import * as categoryService from "../services/categoryService";

/**
 * The shared category cache: ONE request feeds the admin table, the event
 * form dropdown and the events filter.
 *
 * It always holds every category (includeInactive: true) because the admin
 * table must show the hidden ones; dropdowns derive the active ones with
 * selectActiveCategories instead of asking the API again.
 *
 * state.categories = {
 *   items: [{ id, name, description, isActive, eventCount, createdAt, updatedAt }],
 *   status: "idle" | "loading" | "succeeded" | "failed",
 *   error: string | null,
 *   requestId: the fetch whose answer we are waiting for | null
 * }
 */

/**
 * Loads every category, hidden ones included. Skipped while a load is running.
 * Dispatch it again at any time to refresh (e.g. when a page opens).
 * @returns {Function} a thunk resolving to the categories array
 */
export const fetchCategories = createAsyncThunk(
  "categories/fetchAll",
  () =>
    forSession(() => categoryService.getCategories({ includeInactive: true })),
  {
    // returning false cancels the thunk: no second request while one is running
    condition: (_, { getState }) => getState().categories.status !== "loading",
  },
);

/**
 * Creates a category.
 * @param {{ name: string, description?: string|null, isActive?: boolean }} category
 * @returns {Function} a thunk resolving to the new category (use .unwrap() to catch the API's message)
 */
export const createCategory = createAsyncThunk(
  "categories/create",
  (category) => forSession(() => categoryService.createCategory(category)),
);

/**
 * Updates a category (rename, description, hide / show).
 * A thunk takes one argument, so the id and the values go in an object.
 * @param {{ id: number, category: { name: string, description?: string|null, isActive?: boolean } }} arg
 * @returns {Function} a thunk resolving to the updated category
 */
export const updateCategory = createAsyncThunk(
  "categories/update",
  ({ id, category }) =>
    forSession(() => categoryService.updateCategory(id, category)),
);

/**
 * Deletes a category (the DB refuses while events use it).
 * @param {number} id
 * @returns {Function} a thunk resolving to true
 */
export const deleteCategory = createAsyncThunk("categories/delete", (id) =>
  forSession(() => categoryService.deleteCategory(id)),
);

const initialState = {
  items: [],
  status: "idle",
  error: null,
  requestId: null,
};

/**
 * Keeps the list sorted by name, like the API does.
 * @param {Array} items the categories (sorted in place)
 */
const sortByName = (items) =>
  items.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );

const categoriesSlice = createSlice({
  name: "categories",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchCategories.pending, (state, action) => {
        state.status = "loading";
        state.error = null;
        state.requestId = action.meta.requestId;
      })
      .addCase(fetchCategories.fulfilled, (state, action) => {
        // an answer we are no longer waiting for, e.g. the user logged out meanwhile
        if (state.requestId !== action.meta.requestId) {
          return;
        }
        state.status = "succeeded";
        state.items = action.payload;
      })
      .addCase(fetchCategories.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) {
          return;
        }
        state.status = "failed";
        state.error = action.error.message;
      })
      .addCase(createCategory.fulfilled, (state, action) => {
        state.items.push(action.payload);
        sortByName(state.items);
      })
      .addCase(updateCategory.fulfilled, (state, action) => {
        const index = state.items.findIndex(
          (category) => category.id === action.payload.id,
        );
        if (index !== -1) {
          state.items[index] = action.payload;
          sortByName(state.items);
        }
      })
      .addCase(deleteCategory.fulfilled, (state, action) => {
        // meta.arg is what the thunk was called with: the id
        state.items = state.items.filter(
          (category) => category.id !== action.meta.arg,
        );
      })
      .addCase(sessionEnded, () => initialState);
  },
});

// ── Selectors ───────────────────────────────────────────────────────────

/**
 * @param {Object} state the Redux state
 * @returns {Array} every category, hidden ones included
 */
export const selectCategories = (state) => state.categories.items;

/**
 * @param {Object} state the Redux state
 * @returns {"idle"|"loading"|"succeeded"|"failed"} the status of the last load
 */
export const selectCategoriesStatus = (state) => state.categories.status;

/**
 * @param {Object} state the Redux state
 * @returns {string|null} the message of the last failed load
 */
export const selectCategoriesError = (state) => state.categories.error;

/**
 * Only the first load shows a spinner; later ones refresh the list in the background.
 * @param {Object} state the Redux state
 * @returns {boolean} true while there is nothing to show yet
 */
export const selectCategoriesLoading = ({ categories }) =>
  categories.status === "idle" ||
  (categories.status === "loading" && categories.items.length === 0);

/**
 * Derived data for the dropdowns: new events can only use visible categories.
 * Recomputed only when the items change.
 * @returns {Array} the categories with isActive: true
 */
export const selectActiveCategories = createSelector(
  [selectCategories],
  (items) => items.filter((category) => category.isActive),
);

export default categoriesSlice.reducer;
