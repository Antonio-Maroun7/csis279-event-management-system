import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { NotificationsResolver } from './graphql/notifications.resolver.js';
import { Notification } from './notification.model.js';
import { NotificationsListener } from './notifications.listener.js';
import { notificationsPubSubProvider } from './notifications.pubsub.js';
import { NotificationsRepository } from './notifications.repository.js';
import { NotificationsScheduler } from './notifications.scheduler.js';
import { NotificationsService } from './notifications.service.js';
import { RealtimeModule } from '../realtime/realtime.module.js';

/**
 * Notifications feature: the database writes them (migration 011),
 * NotificationsListener hears them (PostgreSQL LISTEN) and the
 * `notificationAdded` GraphQL subscription pushes them to the browser.
 */
@Module({
  imports: [SequelizeModule.forFeature([Notification]), RealtimeModule],
  providers: [
    NotificationsService,
    NotificationsRepository,
    NotificationsResolver,
    NotificationsListener,
    NotificationsScheduler,
    notificationsPubSubProvider,
  ],
})
export class NotificationsModule {}
