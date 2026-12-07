import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "../../../test/renderWithStore";
import * as notificationService from "../services/notificationService";
import {
  fetchUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
  notificationReceived,
  RECENT_LIMIT,
  selectRecentNotifications,
  selectUnreadCount,
} from "./notificationsSlice";

vi.mock("../services/notificationService");

/**
 * @param id the notification id
 * @param isRead already read?
 * @returns a notification as the API sends it
 */
const notif = (id, isRead = false) => ({
  id,
  eventId: 7,
  eventTitle: "Meetup",
  type: "UPDATED",
  message: `Message ${id}`,
  isRead,
  createdAt: "2026-12-07T10:00:00Z",
});

describe("notificationsSlice", () => {
  beforeEach(() => vi.resetAllMocks());

  it("notificationReceived: newest on top, the badge goes up, the bell keeps the 5 latest", () => {
    const store = makeStore({ id: 4 });
    for (let id = 1; id <= RECENT_LIMIT + 2; id += 1) {
      store.dispatch(notificationReceived(notif(id)));
    }
    const recent = selectRecentNotifications(store.getState());
    expect(recent.map((n) => n.id)).toEqual([7, 6, 5, 4, 3]);
    expect(selectUnreadCount(store.getState())).toBe(7);
  });

  it("notificationReceived ignores a notification it already has (no double count)", () => {
    const store = makeStore({ id: 4 });
    store.dispatch(notificationReceived(notif(1)));
    store.dispatch(notificationReceived(notif(1)));
    expect(selectRecentNotifications(store.getState())).toHaveLength(1);
    expect(selectUnreadCount(store.getState())).toBe(1);
  });

  it("markNotificationRead lowers the badge once; an already-read one is not sent again", async () => {
    notificationService.markNotificationRead.mockResolvedValue(notif(1, true));
    const store = makeStore({ id: 4 });
    store.dispatch(notificationReceived(notif(1)));

    await store.dispatch(markNotificationRead(1));
    await store.dispatch(markNotificationRead(1));

    expect(notificationService.markNotificationRead).toHaveBeenCalledTimes(1);
    expect(selectUnreadCount(store.getState())).toBe(0);
    expect(selectRecentNotifications(store.getState())[0].isRead).toBe(true);
  });

  it("markAllNotificationsRead: skipped when nothing is unread, else every item is read", async () => {
    notificationService.markAllNotificationsRead.mockResolvedValue(2);
    const store = makeStore({ id: 4 });

    await store.dispatch(markAllNotificationsRead());
    expect(notificationService.markAllNotificationsRead).not.toHaveBeenCalled();

    store.dispatch(notificationReceived(notif(1)));
    store.dispatch(notificationReceived(notif(2)));
    await store.dispatch(markAllNotificationsRead());
    expect(selectUnreadCount(store.getState())).toBe(0);
    expect(
      selectRecentNotifications(store.getState()).every((n) => n.isRead),
    ).toBe(true);
  });

  it("no request at all for a visitor (no session)", async () => {
    const store = makeStore(null);
    await store.dispatch(fetchUnreadCount());
    expect(notificationService.getUnreadCount).not.toHaveBeenCalled();
  });

  it("sessionEnded: the next user never sees these notifications", () => {
    const store = makeStore({ id: 4 });
    store.dispatch(notificationReceived(notif(1)));
    store.dispatch({ type: "auth/sessionEnded", payload: "logout" });
    expect(selectRecentNotifications(store.getState())).toEqual([]);
    expect(selectUnreadCount(store.getState())).toBe(0);
  });
});
