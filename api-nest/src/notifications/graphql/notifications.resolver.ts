import { Inject } from '@nestjs/common';
import {
  Args,
  Context,
  Int,
  Mutation,
  Query,
  Resolver,
  Subscription,
} from '@nestjs/graphql';
import { PubSub } from 'graphql-subscriptions';
import type { AuthenticatedRequest } from '../../common/authenticated-request.js';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { NotificationFilterDto } from '../dto/notification-filter.dto.js';
import {
  NOTIFICATIONS_PUB_SUB,
  notificationChannel,
} from '../notifications.pubsub.js';
import type { NotificationRecord } from '../notifications.repository.js';
import type { MyNotificationPage } from '../notifications.service.js';
import { NotificationsService } from '../notifications.service.js';
import { NotificationPageType, NotificationType } from './notification.type.js';

/**
 * GraphQL operations for the logged-in user's notifications.
 * No permission needed: everybody has notifications, and only their own.
 */
@Resolver(() => NotificationType)
export class NotificationsResolver {
  /**
   * Creates the NotificationsResolver; Nest provides the dependencies.
   * @param notificationsService the rules
   * @param pubSub where NotificationsListener publishes new notifications
   */
  constructor(
    private readonly notificationsService: NotificationsService,
    @Inject(NOTIFICATIONS_PUB_SUB) private readonly pubSub: PubSub,
  ) {}

  /**
   * @param filter optional unreadOnly, page, limit
   * @param request the HTTP request (AuthGuard set userId)
   * @returns one page of notifications and the unread count
   */
  @Query(() => NotificationPageType, { description: 'The bell, newest first' })
  myNotifications(
    @Args('filter', { type: () => NotificationFilterDto, nullable: true })
    filter: NotificationFilterDto | undefined,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<MyNotificationPage> {
    return this.notificationsService.findMine(request.userId, filter);
  }

  /**
   * @param request the HTTP request
   * @returns the number on the bell
   */
  @Query(() => Int, {
    description:
      'Number of unread notifications of the logged-in user (the bell badge)',
  })
  unreadNotificationCount(
    @Context('req') request: AuthenticatedRequest,
  ): Promise<number> {
    return this.notificationsService.countUnread(request.userId);
  }

  /**
   * @param id one of the user's notifications
   * @param request the HTTP request
   * @returns the notification, now read
   */
  @Mutation(() => NotificationType, {
    description: 'Mark one of your notifications as read',
  })
  markNotificationRead(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<NotificationRecord> {
    return this.notificationsService.markRead(request.userId, id);
  }

  /**
   * @param request the HTTP request
   * @returns how many notifications were marked as read
   */
  @Mutation(() => Int, {
    description:
      'Mark every notification of the logged-in user as read; returns how many changed',
  })
  markAllNotificationsRead(
    @Context('req') request: AuthenticatedRequest,
  ): Promise<number> {
    return this.notificationsService.markAllRead(request.userId);
  }

  /**
   * Live push over WebSocket (ws://.../api/graphql, protocol graphql-ws).
   * The token goes in the connection params {"Authorization": "Bearer ..."}
   * (or the Authorization header of the WebSocket request); AuthGuard checks it
   * once, when the subscription starts.
   * @param request the WebSocket "request" built in graphql-context.ts
   * @returns the stream of the user's new notifications
   */
  @Subscription(() => NotificationType, {
    description: 'Each new notification of the logged-in user, as it happens',
  })
  notificationAdded(
    @Context('req') request: AuthenticatedRequest,
  ): AsyncIterableIterator<unknown> {
    return this.pubSub.asyncIterableIterator(
      notificationChannel(request.userId),
    );
  }
}
