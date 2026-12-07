import { registerEnumType } from '@nestjs/graphql';

/**
 * What a notification is about (CHECK notifications_type_check, migration 011).
 * Every one of them is written by a database trigger or function, never by the API.
 */
export enum NotificationKind {
  /** to the attendee, with the ticket code (trg_registrations_notify) */
  REGISTERED = 'registered',
  /** to the attendee, at the door (trg_tickets_notify_check_in) */
  CHECKED_IN = 'checked_in',
  /** to every attendee: new time, venue or name (trg_events_notify) */
  UPDATED = 'updated',
  /** to every attendee (trg_events_notify) */
  CANCELLED = 'cancelled',
  /** to every attendee, 24 hours before (send_event_reminders) */
  REMINDER = 'reminder',
  /** to the organizer, when the last seat is taken (trg_registrations_notify) */
  SOLD_OUT = 'sold_out',
}

registerEnumType(NotificationKind, {
  name: 'NotificationKind',
  description:
    'What a notification is about: REGISTERED, CHECKED_IN, UPDATED, CANCELLED, SOLD_OUT or REMINDER',
});
