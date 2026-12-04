import { registerEnumType } from '@nestjs/graphql';

/**
 * The life of an event (CHECK events_status_check; the allowed moves are
 * enforced by the trigger trg_events_check_rules, migration 009):
 *
 *   draft ──publish──> published ──(ends)──> completed
 *     │                    │
 *     └──cancel──> cancelled <──cancel──┘
 */
export enum EventStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  CANCELLED = 'cancelled',
  COMPLETED = 'completed',
}

registerEnumType(EventStatus, {
  name: 'EventStatus',
  description:
    'DRAFT: only the organizer sees it. PUBLISHED: open to attendees.',
});
