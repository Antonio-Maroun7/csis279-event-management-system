import { registerEnumType } from '@nestjs/graphql';

/**
 * Status of a registration (CHECK registrations_status_check).
 * The only move is confirmed -> cancelled (trigger trg_registrations_check_update).
 */
export enum RegistrationStatus {
  CONFIRMED = 'confirmed',
  CANCELLED = 'cancelled',
}

registerEnumType(RegistrationStatus, {
  name: 'RegistrationStatus',
  description:
    'CONFIRMED (a seat is taken) or CANCELLED (the seat was given back)',
});

/**
 * The tabs of the attendee's "My tickets" page.
 */
export enum RegistrationTab {
  /** confirmed, event not cancelled and not ended: soonest first */
  UPCOMING = 'upcoming',
  /** confirmed, event ended: most recent first */
  PAST = 'past',
  /** the registration or its event was cancelled */
  CANCELLED = 'cancelled',
}

registerEnumType(RegistrationTab, {
  name: 'RegistrationTab',
  description: 'UPCOMING (default), PAST or CANCELLED',
});
