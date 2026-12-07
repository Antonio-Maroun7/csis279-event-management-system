import { ConfigService } from '@nestjs/config';
import { PubSub } from 'graphql-subscriptions';
import { EventSeatsListener } from '../events/event-seats.listener.js';
import { EventStatus } from '../events/event-status.enum.js';
import { NotificationsListener } from '../notifications/notifications.listener.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { PgListenerService } from './pg-listener.service.js';

/**
 * Collects what a PubSub publishes on one channel.
 * @param pubSub the PubSub
 * @param channel the channel to watch
 * @returns the payloads received so far (filled as they arrive)
 */
const collect = async (pubSub: PubSub, channel: string) => {
  const received: unknown[] = [];
  await pubSub.subscribe(channel, (payload) => {
    received.push(payload);
  });
  return received;
};

describe('PgListenerService', () => {
  const pgListener = () => new PgListenerService(new ConfigService({}));

  it('calls every handler of the channel, and only of that channel', async () => {
    const listener = pgListener();
    const a = vi.fn();
    const b = vi.fn();
    const other = vi.fn();
    listener.listen('seats', a);
    listener.listen('seats', b);
    listener.listen('other', other);

    await listener.dispatch('seats', '{"x":1}');

    expect(a).toHaveBeenCalledWith('{"x":1}');
    expect(b).toHaveBeenCalledWith('{"x":1}');
    expect(other).not.toHaveBeenCalled();
  });

  it('keeps calling the other handlers when one throws', async () => {
    const listener = pgListener();
    const after = vi.fn();
    listener.listen('seats', () => {
      throw new Error('boom');
    });
    listener.listen('seats', after);

    await listener.dispatch('seats', '{}');

    expect(after).toHaveBeenCalled();
  });

  it('stops calling a handler once it is removed', async () => {
    const listener = pgListener();
    const handler = vi.fn();
    const stop = listener.listen('seats', handler);
    stop();

    await listener.dispatch('seats', '{}');

    expect(handler).not.toHaveBeenCalled();
  });

  it('refuses a channel name that is not a plain identifier (it goes in LISTEN)', () => {
    expect(() => pgListener().listen('x; DROP TABLE users', vi.fn())).toThrow(
      'Invalid channel name',
    );
  });
});

describe('EventSeatsListener', () => {
  /** @returns a listener wired to a real PubSub and dispatcher */
  const setup = () => {
    const pgListener = new PgListenerService(new ConfigService({}));
    const pubSub = new PubSub();
    const listener = new EventSeatsListener(pgListener, pubSub);
    listener.onModuleInit();
    return { pgListener, pubSub };
  };

  it("publishes the database's numbers on the event's own channel", async () => {
    const { pgListener, pubSub } = setup();
    const received = await collect(pubSub, 'event_seats:12');

    await pgListener.dispatch(
      'event_seats_changed',
      '{"eventId": 12, "seatsTaken": 40, "seatsLeft": 10, "status": "published"}',
    );

    expect(received).toEqual([
      {
        eventSeatsChanged: {
          eventId: 12,
          seatsTaken: 40,
          seatsLeft: 10,
          status: EventStatus.PUBLISHED,
        },
      },
    ]);
  });

  it('never publishes a draft, an unknown status or a broken payload', async () => {
    const { pgListener, pubSub } = setup();
    const received = await collect(pubSub, 'event_seats:12');

    for (const payload of [
      '{"eventId": 12, "seatsTaken": 0, "seatsLeft": 5, "status": "draft"}',
      '{"eventId": 12, "seatsTaken": 0, "seatsLeft": 5, "status": "weird"}',
      'not json',
      undefined,
    ]) {
      await pgListener.dispatch('event_seats_changed', payload);
    }

    expect(received).toEqual([]);
  });
});

describe('NotificationsListener', () => {
  it("reads the notification and publishes it on its user's channel", async () => {
    const pgListener = new PgListenerService(new ConfigService({}));
    const pubSub = new PubSub();
    const notification = { id: 18, userId: 6, message: 'Hi' };
    const findById = vi.fn().mockResolvedValue(notification);
    const repository = { findById } as unknown as NotificationsRepository;
    new NotificationsListener(pgListener, repository, pubSub).onModuleInit();
    const received = await collect(pubSub, 'notification_added:6');

    await pgListener.dispatch('notification_added', '{"id": 18, "userId": 6}');

    expect(findById).toHaveBeenCalledWith(18);
    expect(received).toEqual([{ notificationAdded: notification }]);
  });
});
