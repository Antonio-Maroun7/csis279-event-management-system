import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PubSub } from 'graphql-subscriptions';
import { PgListenerService } from '../realtime/pg-listener.service.js';
import { EventStatus } from './event-status.enum.js';
import {
  EVENT_SEATS_PUB_SUB,
  eventSeatsChannel,
} from './event-seats.pubsub.js';

/** The pg_notify channel of the triggers of migration 013. */
export const EVENT_SEATS_CHANNEL = 'event_seats_changed';

/** The seat numbers of an event, as computed by notify_event_seats() (migration 013). */
export interface EventSeats {
  eventId: number;
  seatsTaken: number;
  seatsLeft: number;
  status: EventStatus;
}

/**
 * Forwards the seat changes announced by the database to the browsers that
 * show the event (subscription `eventSeatsChanged`). The numbers arrive
 * complete in the pg_notify payload: nothing is read or recomputed here.
 */
@Injectable()
export class EventSeatsListener implements OnModuleInit {
  private readonly logger = new Logger(EventSeatsListener.name);

  /**
   * Creates the EventSeatsListener; Nest provides the dependencies.
   * @param pgListener the shared LISTEN connection
   * @param pubSub delivers the change to the subscriptions of that event
   */
  constructor(
    private readonly pgListener: PgListenerService,
    @Inject(EVENT_SEATS_PUB_SUB) private readonly pubSub: PubSub,
  ) {}

  /** Registers the channel before the connection opens. */
  onModuleInit(): void {
    this.pgListener.listen(EVENT_SEATS_CHANNEL, (payload) =>
      this.forward(payload),
    );
  }

  /**
   * @param payload e.g. {"eventId": 12, "seatsTaken": 40, "seatsLeft": 10, "status": "published"}
   * @returns resolves once published; a draft or a malformed payload is ignored
   */
  async forward(payload: string | undefined): Promise<void> {
    try {
      const seats = JSON.parse(payload ?? '{}') as Partial<EventSeats>;
      const statuses: string[] = Object.values(EventStatus);
      // drafts are private (the database never sends them; checked twice)
      if (
        !seats.eventId ||
        !statuses.includes(String(seats.status)) ||
        seats.status === EventStatus.DRAFT
      ) {
        return;
      }
      await this.pubSub.publish(eventSeatsChannel(seats.eventId), {
        eventSeatsChanged: {
          eventId: seats.eventId,
          seatsTaken: Number(seats.seatsTaken),
          seatsLeft: Number(seats.seatsLeft),
          status: seats.status,
        },
      });
    } catch (error) {
      this.logger.error(`Could not forward seats ${payload}: ${String(error)}`);
    }
  }
}
