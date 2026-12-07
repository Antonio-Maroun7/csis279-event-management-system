import { Field, Int, ObjectType } from '@nestjs/graphql';
import { NotificationKind } from '../notification-kind.enum.js';

/** GraphQL type `Notification`: written by the database, shown in the bell. */
@ObjectType('Notification', {
  description:
    'A notification written by the database (registration, check-in, event change, sold out, reminder)',
})
export class NotificationType {
  @Field(() => Int, { description: 'Unique id' })
  id: number;

  @Field(() => Int, { description: 'The event it is about (link target)' })
  eventId: number;

  @Field({ description: 'Title of the event the notification is about' })
  eventTitle: string;

  @Field(() => NotificationKind, {
    description:
      'What happened: REGISTERED, CHECKED_IN, UPDATED, CANCELLED, SOLD_OUT or REMINDER',
  })
  type: NotificationKind;

  @Field({ description: 'The text shown to the user' })
  message: string;

  @Field({ description: 'true once the user opened it or marked it as read' })
  isRead: boolean;

  @Field({ description: 'When it was created' })
  createdAt: Date;
}

/** GraphQL type `NotificationPage`: one page of the bell, newest first. */
@ObjectType('NotificationPage', {
  description: 'One page of notifications, with the unread count',
})
export class NotificationPageType {
  @Field(() => [NotificationType], { description: 'The rows of this page' })
  items: NotificationType[];

  @Field(() => Int, { description: 'Notifications matching the filter' })
  total: number;

  @Field(() => Int, { description: "This page's number (the first is 1)" })
  page: number;

  @Field(() => Int, { description: 'Rows per page' })
  limit: number;

  @Field(() => Int, { description: 'At least 1, even when nothing matches' })
  totalPages: number;

  @Field(() => Int, { description: 'Unread notifications (the badge)' })
  unreadCount: number;
}
