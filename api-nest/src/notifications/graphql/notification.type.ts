import { Field, Int, ObjectType } from '@nestjs/graphql';
import { NotificationKind } from '../notification-kind.enum.js';

/** GraphQL type `Notification`: written by the database, shown in the bell. */
@ObjectType('Notification')
export class NotificationType {
  @Field(() => Int)
  id: number;

  @Field(() => Int, { description: 'The event it is about (link target)' })
  eventId: number;

  @Field()
  eventTitle: string;

  @Field(() => NotificationKind)
  type: NotificationKind;

  @Field()
  message: string;

  @Field()
  isRead: boolean;

  @Field()
  createdAt: Date;
}

/** GraphQL type `NotificationPage`: one page of the bell, newest first. */
@ObjectType('NotificationPage')
export class NotificationPageType {
  @Field(() => [NotificationType])
  items: NotificationType[];

  @Field(() => Int, { description: 'Notifications matching the filter' })
  total: number;

  @Field(() => Int)
  page: number;

  @Field(() => Int)
  limit: number;

  @Field(() => Int, { description: 'At least 1, even when nothing matches' })
  totalPages: number;

  @Field(() => Int, { description: 'Unread notifications (the badge)' })
  unreadCount: number;
}
