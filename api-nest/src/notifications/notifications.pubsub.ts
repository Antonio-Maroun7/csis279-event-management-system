import { PubSub } from 'graphql-subscriptions';

/**
 * Injection token of the PubSub that carries new notifications from
 * NotificationsListener to the `notificationAdded` subscriptions.
 * The in-memory PubSub is enough: every API instance LISTENs to PostgreSQL
 * itself, so each one receives every new notification.
 */
export const NOTIFICATIONS_PUB_SUB = 'NOTIFICATIONS_PUB_SUB';

/** The PubSub provider of NotificationsModule. */
export const notificationsPubSubProvider = {
  provide: NOTIFICATIONS_PUB_SUB,
  useValue: new PubSub(),
};

/**
 * Each user has their own channel, so a subscriber only receives their own notifications.
 * @param userId the user
 * @returns the PubSub channel name, e.g. "notification_added:12"
 */
export const notificationChannel = (userId: number): string =>
  `notification_added:${userId}`;
