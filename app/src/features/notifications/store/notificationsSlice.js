import {
  createAsyncThunk,
  createSelector,
  createSlice,
} from "@reduxjs/toolkit";
import forSession from "../../../shared/api/forSession";
import { sessionEnded } from "../../auth/store/authSlice";
import * as notificationService from "../services/notificationService";

/** How many notifications the bell dropdown shows. */
export const RECENT_LIMIT = 5;

/** Notifications per page on /notifications. */
export const PAGE_SIZE = 10;

/**
 * The user's notifications.
 *
 * state.notifications = {
 *   items, paging, unreadOnly, status, error: the list of the /notifications page
 *     (one page, filtered by unreadOnly),
 *   recent, recentStatus, recentError: the 5 latest, for the bell dropdown
 *     (a separate list, so the page filters never change what the bell shows),
 *   unreadCount: the badge,
 *   markingIds, markingAll: requests running (to disable the buttons)
 * }
 * A notification is { id, eventId, eventTitle, type, message, isRead, createdAt }.
 */
const initialState = {
  items: [],
  paging: { page: 1, limit: PAGE_SIZE, total: 0, totalPages: 1 },
  unreadOnly: false,
  status: "idle", // idle | loading | succeeded | failed
  error: null,
  listRequestId: null, // only the latest list request may write the state

  recent: [],
  recentStatus: "idle",
  recentError: null,
  recentRequestId: null,

  unreadCount: 0,
  countRequestId: null,

  markingIds: [],
  markingAll: false,
};

/** @returns {boolean} true when somebody is logged in (the API needs a token) */
const hasSession = (getState) => Boolean(getState().auth.user);

// ── Thunks ───────────────────────────────────────────────────

/**
 * Loads one page of the /notifications list.
 * Skipped when the same page is already loading.
 * @param {{ unreadOnly?: boolean, page?: number, limit?: number }} [filter]
 */
export const fetchNotifications = createAsyncThunk(
  "notifications/fetchNotifications",
  (filter = {}) =>
    forSession(() =>
      notificationService.getNotifications({
        unreadOnly: Boolean(filter.unreadOnly),
        page: filter.page ?? 1,
        limit: filter.limit ?? PAGE_SIZE,
      }),
    ),
  {
    condition: (filter = {}, { getState }) => {
      if (!hasSession(getState)) return false;
      const { status, unreadOnly, paging } = getState().notifications;
      const sameQuery =
        unreadOnly === Boolean(filter.unreadOnly) &&
        paging.page === (filter.page ?? 1);
      return !(status === "loading" && sameQuery);
    },
  },
);

/**
 * Loads the latest notifications for the bell dropdown (and the badge).
 */
export const fetchRecentNotifications = createAsyncThunk(
  "notifications/fetchRecentNotifications",
  () =>
    forSession(() =>
      notificationService.getNotifications({ page: 1, limit: RECENT_LIMIT }),
    ),
  {
    condition: (_arg, { getState }) =>
      hasSession(getState) &&
      getState().notifications.recentStatus !== "loading",
  },
);

/**
 * Loads the number on the badge (called when the bell appears).
 */
export const fetchUnreadCount = createAsyncThunk(
  "notifications/fetchUnreadCount",
  () => forSession(() => notificationService.getUnreadCount()),
  { condition: (_arg, { getState }) => hasSession(getState) },
);

/**
 * Marks one notification as read. Skipped when it is already read or the
 * request is already running (no double click).
 * @param {number} id
 */
export const markNotificationRead = createAsyncThunk(
  "notifications/markNotificationRead",
  (id) => forSession(() => notificationService.markNotificationRead(id)),
  {
    condition: (id, { getState }) => {
      if (!hasSession(getState)) return false;
      const state = getState().notifications;
      const known = [...state.items, ...state.recent].find(
        (item) => item.id === id,
      );
      return !state.markingIds.includes(id) && !known?.isRead;
    },
  },
);

/**
 * Marks every notification as read. Skipped while it is running or when
 * nothing is unread.
 */
export const markAllNotificationsRead = createAsyncThunk(
  "notifications/markAllNotificationsRead",
  () => forSession(() => notificationService.markAllNotificationsRead()),
  {
    condition: (_arg, { getState }) => {
      if (!hasSession(getState)) return false;
      const { markingAll, unreadCount } = getState().notifications;
      return !markingAll && unreadCount > 0;
    },
  },
);

// ── Reducer helpers ──────────────────────────────────────────

/**
 * @param {Object} paging { page, limit, total, totalPages }
 * @param {number} total the new total
 * @returns {Object} the paging with the new total and a matching totalPages
 */
const withTotal = (paging, total) => ({
  ...paging,
  total,
  totalPages: Math.max(1, Math.ceil(total / paging.limit)),
});

/**
 * @param {Object} state the notifications state
 * @param {number} id
 * @returns {boolean} true when the notification is in one of the lists
 */
const isKnown = (state, id) =>
  state.items.some((item) => item.id === id) ||
  state.recent.some((item) => item.id === id);

/**
 * Marks a notification as read in both lists and lowers the badge, once.
 * @param {Object} state the notifications state
 * @param {number} id
 */
const applyRead = (state, id) => {
  const wasUnread = [...state.items, ...state.recent].some(
    (item) => item.id === id && !item.isRead,
  );
  [...state.items, ...state.recent].forEach((item) => {
    if (item.id === id) item.isRead = true;
  });
  if (wasUnread) {
    state.unreadCount = Math.max(0, state.unreadCount - 1);
  }
};

const notificationsSlice = createSlice({
  name: "notifications",
  initialState,
  reducers: {
    /**
     * A notification arrived over the WebSocket: it goes on top of the bell,
     * on top of the page when that shows page 1 (and the filter allows it),
     * and the badge goes up. A notification already in the lists is ignored.
     */
    notificationReceived: (state, action) => {
      const notification = action.payload;
      if (isKnown(state, notification.id)) return;

      state.recent = [notification, ...state.recent].slice(0, RECENT_LIMIT);
      if (!notification.isRead) state.unreadCount += 1;

      const showsOnPage =
        state.paging.page === 1 && (!state.unreadOnly || !notification.isRead);
      if (showsOnPage) {
        state.items = [notification, ...state.items].slice(
          0,
          state.paging.limit,
        );
      }
      if (!state.unreadOnly || !notification.isRead) {
        state.paging = withTotal(state.paging, state.paging.total + 1);
      }
    },
  },
  extraReducers: (builder) => {
    builder
      // the previous user's notifications must never show to the next one
      .addCase(sessionEnded, () => initialState)

      .addCase(fetchNotifications.pending, (state, action) => {
        state.status = "loading";
        state.error = null;
        state.listRequestId = action.meta.requestId;
        state.unreadOnly = Boolean(action.meta.arg?.unreadOnly);
        state.paging.page = action.meta.arg?.page ?? 1;
      })
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        if (state.listRequestId !== action.meta.requestId) return;
        const { items, unreadCount, ...paging } = action.payload;
        state.status = "succeeded";
        state.items = items;
        state.paging = paging;
        state.unreadCount = unreadCount;
      })
      .addCase(fetchNotifications.rejected, (state, action) => {
        if (state.listRequestId !== action.meta.requestId) return;
        state.status = "failed";
        state.error = action.error.message;
      })

      .addCase(fetchRecentNotifications.pending, (state, action) => {
        state.recentStatus = "loading";
        state.recentError = null;
        state.recentRequestId = action.meta.requestId;
      })
      .addCase(fetchRecentNotifications.fulfilled, (state, action) => {
        if (state.recentRequestId !== action.meta.requestId) return;
        state.recentStatus = "succeeded";
        state.recent = action.payload.items;
        state.unreadCount = action.payload.unreadCount;
      })
      .addCase(fetchRecentNotifications.rejected, (state, action) => {
        if (state.recentRequestId !== action.meta.requestId) return;
        state.recentStatus = "failed";
        state.recentError = action.error.message;
      })

      .addCase(fetchUnreadCount.pending, (state, action) => {
        state.countRequestId = action.meta.requestId;
      })
      .addCase(fetchUnreadCount.fulfilled, (state, action) => {
        if (state.countRequestId !== action.meta.requestId) return;
        state.unreadCount = action.payload;
      })

      .addCase(markNotificationRead.pending, (state, action) => {
        state.markingIds.push(action.meta.arg);
      })
      .addCase(markNotificationRead.fulfilled, (state, action) => {
        state.markingIds = state.markingIds.filter(
          (id) => id !== action.meta.arg,
        );
        applyRead(state, action.meta.arg);
      })
      .addCase(markNotificationRead.rejected, (state, action) => {
        state.markingIds = state.markingIds.filter(
          (id) => id !== action.meta.arg,
        );
      })

      .addCase(markAllNotificationsRead.pending, (state) => {
        state.markingAll = true;
      })
      .addCase(markAllNotificationsRead.fulfilled, (state) => {
        state.markingAll = false;
        state.items.forEach((item) => {
          item.isRead = true;
        });
        state.recent.forEach((item) => {
          item.isRead = true;
        });
        state.unreadCount = 0;
      })
      .addCase(markAllNotificationsRead.rejected, (state) => {
        state.markingAll = false;
      });
  },
});

/**
 * Action: a notification arrived over the WebSocket (prepended, badge + 1, no duplicates).
 * payload: { id, eventId, eventTitle, type, message, isRead, createdAt }
 */
export const notificationReceived =
  notificationsSlice.actions.notificationReceived;

// ── Selectors ────────────────────────────────────────────────

const selectListStatus = (state) => state.notifications.status;
const selectListError = (state) => state.notifications.error;
const selectUnreadOnly = (state) => state.notifications.unreadOnly;
const selectMarkingAll = (state) => state.notifications.markingAll;
const selectMarkingIds = (state) => state.notifications.markingIds;

/** @returns {Object[]} the notifications of the current /notifications page */
export const selectNotifications = (state) => state.notifications.items;

/** @returns {Object[]} the latest notifications, for the bell dropdown */
export const selectRecentNotifications = (state) => state.notifications.recent;

/** @returns {number} the unread notifications (the badge) */
export const selectUnreadCount = (state) => state.notifications.unreadCount;

/** @returns {{ page, limit, total, totalPages }} the paging of the page list */
export const selectNotificationsPaging = (state) => state.notifications.paging;

/**
 * The state of the /notifications list and the running requests, as one
 * object that only changes when one of them does.
 * @returns {{ status: string, error: string|null, unreadOnly: boolean,
 *   markingAll: boolean, markingIds: number[] }}
 */
export const selectNotificationsListState = createSelector(
  [
    selectListStatus,
    selectListError,
    selectUnreadOnly,
    selectMarkingAll,
    selectMarkingIds,
  ],
  (status, error, unreadOnly, markingAll, markingIds) => ({
    status,
    error,
    unreadOnly,
    markingAll,
    markingIds,
  }),
);

/** @returns {string} idle | loading | succeeded | failed (the bell list) */
export const selectRecentStatus = (state) => state.notifications.recentStatus;

/** @returns {string|null} the error of the bell list */
export const selectRecentError = (state) => state.notifications.recentError;

export default notificationsSlice.reducer;
