import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { NotificationKind } from './notification-kind.enum.js';
import { Notification } from './notification.model.js';

/** A notification as the API returns it, with the title of its event. */
export interface NotificationRecord {
  id: number;
  userId: number;
  eventId: number;
  eventTitle: string;
  type: NotificationKind;
  message: string;
  isRead: boolean;
  createdAt: Date;
}

/** One page of a user's notifications. */
export interface NotificationPage {
  items: NotificationRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Filters of the notifications list (defaults already applied). */
export interface NotificationFilter {
  userId: number;
  unreadOnly: boolean;
  page: number;
  limit: number;
}

// n = notifications, e = events
const COLUMNS = `
  n.id, n.user_id AS "userId", n.event_id AS "eventId", e.title AS "eventTitle",
  n.type, n.message, n.is_read AS "isRead", n.created_at AS "createdAt"`;

const FROM = `
  FROM public.notifications n
  JOIN public.events e ON e.id = n.event_id`;

/**
 * Database access for notifications. Creating them is the database's job
 * (triggers of migration 011); this class reads them and marks them as read.
 */
@Injectable()
export class NotificationsRepository {
  /**
   * Creates the NotificationsRepository; Nest provides the dependencies.
   * @param notificationModel the typeof Notification (injected by Nest)
   * @param sequelize the Sequelize (injected by Nest)
   */
  constructor(
    @InjectModel(Notification)
    private readonly notificationModel: typeof Notification,
    private readonly sequelize: Sequelize,
  ) {}

  /**
   * @param id the notification id
   * @returns the notification, or undefined
   */
  async findById(id: number): Promise<NotificationRecord | undefined> {
    const rows = await this.sequelize.query<NotificationRecord>(
      `SELECT ${COLUMNS} ${FROM} WHERE n.id = :id`,
      { replacements: { id }, type: QueryTypes.SELECT },
    );
    return rows[0];
  }

  /**
   * Newest first.
   * @param filter userId, unreadOnly, page, limit
   * @returns one page of the user's notifications
   */
  async findPage(filter: NotificationFilter): Promise<NotificationPage> {
    const where = `n.user_id = :userId AND (NOT :unreadOnly OR NOT n.is_read)`;
    const replacements = {
      userId: filter.userId,
      unreadOnly: filter.unreadOnly,
    };
    const [items, count] = await Promise.all([
      this.sequelize.query<NotificationRecord>(
        `SELECT ${COLUMNS} ${FROM} WHERE ${where}
         ORDER BY n.created_at DESC, n.id DESC
         LIMIT :limit OFFSET :offset`,
        {
          replacements: {
            ...replacements,
            limit: filter.limit,
            offset: (filter.page - 1) * filter.limit,
          },
          type: QueryTypes.SELECT,
        },
      ),
      this.sequelize.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM public.notifications n WHERE ${where}`,
        { replacements, type: QueryTypes.SELECT, plain: true },
      ),
    ]);
    const total = count?.total ?? 0;
    return {
      items,
      total,
      page: filter.page,
      limit: filter.limit,
      totalPages: Math.max(1, Math.ceil(total / filter.limit)),
    };
  }

  /**
   * @param userId the user
   * @returns how many of the user's notifications are unread (the bell's badge)
   */
  countUnread(userId: number): Promise<number> {
    return this.notificationModel.count({ where: { userId, isRead: false } });
  }

  /**
   * Marks one notification as read (the trigger allows only false -> true).
   * @param id the notification id
   * @returns resolves once saved
   */
  async markRead(id: number): Promise<void> {
    await this.notificationModel.update(
      { isRead: true },
      { where: { id, isRead: false } },
    );
  }

  /**
   * @param userId the user
   * @returns how many notifications were marked as read
   */
  async markAllRead(userId: number): Promise<number> {
    const [count] = await this.notificationModel.update(
      { isRead: true },
      { where: { userId, isRead: false } },
    );
    return count;
  }

  /**
   * Calls the SQL function send_event_reminders() (migration 011).
   * @returns how many reminders were created (0 when they were all sent already)
   */
  async sendReminders(): Promise<number> {
    const row = await this.sequelize.query<{ sent: number }>(
      'SELECT public.send_event_reminders() AS sent',
      { type: QueryTypes.SELECT, plain: true },
    );
    return row?.sent ?? 0;
  }
}
