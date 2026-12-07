import { Injectable, NotFoundException } from '@nestjs/common';
import { NotificationFilterDto } from './dto/notification-filter.dto.js';
import {
  NotificationPage,
  NotificationRecord,
  NotificationsRepository,
} from './notifications.repository.js';

/** The bell: one page of notifications and the unread count for the badge. */
export interface MyNotificationPage extends NotificationPage {
  unreadCount: number;
}

/**
 * A user's notifications. Every logged-in user has them, so no permission is
 * needed; a user only ever sees and changes their own.
 */
@Injectable()
export class NotificationsService {
  /**
   * Creates the NotificationsService; Nest provides the dependencies.
   * @param notificationsRepository the NotificationsRepository (injected by Nest)
   */
  constructor(
    private readonly notificationsRepository: NotificationsRepository,
  ) {}

  /**
   * @param userId the logged-in user
   * @param filter optional unreadOnly (false), page (1), limit (10)
   * @returns one page, newest first, and the unread count
   */
  async findMine(
    userId: number,
    filter?: NotificationFilterDto | null,
  ): Promise<MyNotificationPage> {
    const [page, unreadCount] = await Promise.all([
      this.notificationsRepository.findPage({
        userId,
        unreadOnly: filter?.unreadOnly ?? false,
        page: filter?.page ?? 1,
        limit: filter?.limit ?? 10,
      }),
      this.notificationsRepository.countUnread(userId),
    ]);
    return { ...page, unreadCount };
  }

  /**
   * @param userId the logged-in user
   * @returns how many of their notifications are unread
   */
  countUnread(userId: number): Promise<number> {
    return this.notificationsRepository.countUnread(userId);
  }

  /**
   * Marking a notification that is already read is not an error.
   * @param userId the logged-in user
   * @param id one of their notifications
   * @returns the notification, now read
   * @throws NotFoundException when it is not theirs
   */
  async markRead(userId: number, id: number): Promise<NotificationRecord> {
    const notification = await this.notificationsRepository.findById(id);
    // someone else's notification doesn't exist for this user
    if (!notification || notification.userId !== userId) {
      throw new NotFoundException('Notification not found');
    }
    if (notification.isRead) return notification;
    await this.notificationsRepository.markRead(id);
    return { ...notification, isRead: true };
  }

  /**
   * @param userId the logged-in user
   * @returns how many notifications were marked as read
   */
  markAllRead(userId: number): Promise<number> {
    return this.notificationsRepository.markAllRead(userId);
  }
}
