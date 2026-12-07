import { Inject } from '@nestjs/common';
import { Args, Int, Resolver, Subscription } from '@nestjs/graphql';
import { PubSub } from 'graphql-subscriptions';
import { Public } from '../../auth/public.decorator.js';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import {
  EVENT_SEATS_PUB_SUB,
  eventSeatsChannel,
} from '../event-seats.pubsub.js';
import { EventSeatsType } from './event-seats.type.js';

/**
 * Live seat counts. Public: visitors see the seats of published events
 * without an account, so the subscription needs no token.
 */
@Resolver()
export class EventSeatsResolver {
  /**
   * Creates the EventSeatsResolver; Nest provides the dependencies.
   * @param pubSub the seat changes forwarded by EventSeatsListener
   */
  constructor(@Inject(EVENT_SEATS_PUB_SUB) private readonly pubSub: PubSub) {}

  /**
   * Over WebSocket (ws://.../api/graphql, protocol graphql-ws), no token needed.
   * Drafts are never broadcast (the database skips them).
   * @param eventId the event shown on the page
   * @returns the stream of its seat changes
   */
  @Public()
  @Subscription(() => EventSeatsType, {
    description:
      'The seats of one event, each time a registration or the event changes (public; drafts are never sent)',
  })
  eventSeatsChanged(
    @Args('eventId', { type: () => Int }, ParseIdPipe) eventId: number,
  ): AsyncIterableIterator<unknown> {
    return this.pubSub.asyncIterableIterator(eventSeatsChannel(eventId));
  }
}
