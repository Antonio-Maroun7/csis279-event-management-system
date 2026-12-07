import graphqlFetch from "../../../shared/api/graphqlFetch";
import { compactFilter } from "../../../shared/utils/format";
import { getGraphqlWsClient } from "../../../shared/api/graphqlWsClient";

// the fields of a Notification the bell and the page show
// (eventId is the link target: /events/:eventId)
const NOTIFICATION_FIELDS =
  "id eventId eventTitle type message isRead createdAt";

/**
 * query myNotifications: the bell, newest first.
 * @param {{ unreadOnly?: boolean, page?: number, limit?: number }} [filter]
 * @returns {Promise<{ items: Object[], page: number, limit: number, total: number,
 *   totalPages: number, unreadCount: number }>} items are
 *   { id, eventId, eventTitle, type, message, isRead, createdAt } with type one of
 *   CANCELLED | CHECKED_IN | REGISTERED | REMINDER | SOLD_OUT | UPDATED
 */
export const getNotifications = async (filter = {}) => {
  const data = await graphqlFetch(
    `query MyNotifications($filter: NotificationFilterInput) {
      myNotifications(filter: $filter) {
        items { ${NOTIFICATION_FIELDS} }
        page limit total totalPages unreadCount
      }
    }`,
    { filter: compactFilter(filter) },
  );
  return data.myNotifications;
};

/**
 * query unreadNotificationCount: the number on the badge.
 * @returns {Promise<number>}
 */
export const getUnreadCount = async () => {
  const data = await graphqlFetch(
    `query UnreadNotificationCount { unreadNotificationCount }`,
  );
  return data.unreadNotificationCount;
};

/**
 * mutation markNotificationRead
 * @param {number} id the notification
 * @returns {Promise<Object>} the updated notification
 */
export const markNotificationRead = async (id) => {
  const data = await graphqlFetch(
    `mutation MarkNotificationRead($id: Int!) {
      markNotificationRead(id: $id) { ${NOTIFICATION_FIELDS} }
    }`,
    { id },
  );
  return data.markNotificationRead;
};

/**
 * mutation markAllNotificationsRead
 * @returns {Promise<number>} how many notifications were marked as read
 */
export const markAllNotificationsRead = async () => {
  const data = await graphqlFetch(
    `mutation MarkAllNotificationsRead { markAllNotificationsRead }`,
  );
  return data.markAllNotificationsRead;
};

/**
 * subscription notificationAdded over the WebSocket: each new notification of
 * the logged-in user, as it happens. The socket authenticates with the token
 * saved when it connects; when the token changes the client is reset, which
 * completes this subscription (see onGraphqlWsReset).
 * @param {Object} handlers
 * @param {(notification: Object) => void} handlers.onNotification a new notification
 * @param {(error: unknown) => void} [handlers.onError] the socket failed for good
 * @returns {() => void} a function that stops the subscription
 */
export const subscribeToNotifications = ({ onNotification, onError }) =>
  getGraphqlWsClient().subscribe(
    { query: `subscription { notificationAdded { ${NOTIFICATION_FIELDS} } }` },
    {
      next: (result) => {
        if (result.data?.notificationAdded) {
          onNotification(result.data.notificationAdded);
        }
      },
      error: (error) => onError?.(error),
      complete: () => {},
    },
  );
