import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ExclusionConstraintError } from 'sequelize';
import { PermissionsRepository } from '../permissions/permissions.repository.js';
import { CreateEventDto } from './dto/create-event.dto.js';
import { EventStatus } from './event-status.enum.js';
import { EventRecord, EventsRepository } from './events.repository.js';
import { EventsService } from './events.service.js';

const ORGANIZER = 3;
const OTHER = 9;
const ADMIN = 1;

/**
 * @param status the event status
 * @returns an event of ORGANIZER
 */
const eventOf = (status: EventStatus): EventRecord =>
  ({ id: 7, organizerId: ORGANIZER, status, title: 'Meetup' }) as EventRecord;

/**
 * @param event what findById returns
 * @returns the service with mocked repositories (ADMIN has events:manage_any)
 */
const setup = (event: EventRecord | undefined) => {
  const eventsRepository = {
    findById: vi.fn().mockResolvedValue(event),
    create: vi.fn(),
    setStatus: vi.fn(),
    findOverlapping: vi.fn(),
  };
  const findCodesByUserId = vi.fn((userId: number) =>
    Promise.resolve(
      userId === ADMIN
        ? ['events:create', 'events:manage_any']
        : ['events:create'],
    ),
  );
  const service = new EventsService(
    eventsRepository as unknown as EventsRepository,
    { findCodesByUserId } as unknown as PermissionsRepository,
  );
  return { service, eventsRepository };
};

describe('EventsService.findManageable (who may manage an event)', () => {
  it('lets the organizer manage their own event', async () => {
    const { service } = setup(eventOf(EventStatus.PUBLISHED));
    await expect(service.findManageable(7, ORGANIZER)).resolves.toMatchObject({
      id: 7,
    });
  });

  it('lets a user with events:manage_any manage any event', async () => {
    const { service } = setup(eventOf(EventStatus.PUBLISHED));
    await expect(service.findManageable(7, ADMIN)).resolves.toMatchObject({
      id: 7,
    });
  });

  it("refuses another organizer's published event: FORBIDDEN", async () => {
    const { service } = setup(eventOf(EventStatus.PUBLISHED));
    await expect(service.findManageable(7, OTHER)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("hides another organizer's draft: NOT_FOUND, not FORBIDDEN", async () => {
    const { service } = setup(eventOf(EventStatus.DRAFT));
    await expect(service.findManageable(7, OTHER)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('answers NOT_FOUND for a missing event', async () => {
    const { service } = setup(undefined);
    await expect(service.findManageable(7, ORGANIZER)).rejects.toThrow(
      'Event not found',
    );
  });
});

describe('EventsService.findOne (public details)', () => {
  it('shows a draft to nobody but its manager', async () => {
    const { service } = setup(eventOf(EventStatus.DRAFT));
    await expect(service.findOne(7)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.findOne(7, OTHER)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.findOne(7, ORGANIZER)).resolves.toMatchObject({
      id: 7,
    });
  });

  it('shows a published event to everybody, visitors included', async () => {
    const { service } = setup(eventOf(EventStatus.PUBLISHED));
    await expect(service.findOne(7)).resolves.toMatchObject({ id: 7 });
  });
});

describe('EventsService.create (double booking)', () => {
  const input = {
    title: 'Talk',
    venueId: 2,
    categoryId: 1,
    capacity: 10,
    price: 0,
    startTime: new Date('2027-01-10T10:00:00Z'),
    endTime: new Date('2027-01-10T12:00:00Z'),
    publish: true,
  };

  it("turns the EXCLUDE error into CONFLICT naming the venue and the organizer's own event", async () => {
    const { service, eventsRepository } = setup(undefined);
    eventsRepository.create.mockRejectedValue(new ExclusionConstraintError({}));
    eventsRepository.findOverlapping.mockResolvedValue({
      venueName: 'Innovation Hall',
      title: 'My other talk',
      organizerId: ORGANIZER,
    });

    const promise = service.create(ORGANIZER, input as CreateEventDto);
    await expect(promise).rejects.toBeInstanceOf(ConflictException);
    await expect(promise).rejects.toThrow(
      'Innovation Hall is already booked at that time for "My other talk"',
    );
  });

  it("never reveals the title of another organizer's event", async () => {
    const { service, eventsRepository } = setup(undefined);
    eventsRepository.create.mockRejectedValue(new ExclusionConstraintError({}));
    eventsRepository.findOverlapping.mockResolvedValue({
      venueName: 'Innovation Hall',
      title: 'Secret',
      organizerId: OTHER,
    });

    await expect(
      service.create(ORGANIZER, input as CreateEventDto),
    ).rejects.toThrow(/^Innovation Hall is already booked at that time$/);
  });

  it('refuses an end before the start before asking the database', async () => {
    const { service, eventsRepository } = setup(undefined);
    await expect(
      service.create(ORGANIZER, {
        ...input,
        endTime: input.startTime,
      } as CreateEventDto),
    ).rejects.toThrow('End time must be after the start time');
    expect(eventsRepository.create).not.toHaveBeenCalled();
  });

  it('creates a draft unless publish is asked', async () => {
    const { service, eventsRepository } = setup(undefined);
    await service.create(ORGANIZER, {
      ...input,
      publish: false,
    } as CreateEventDto);
    expect(eventsRepository.create).toHaveBeenCalledWith(
      ORGANIZER,
      expect.anything(),
      EventStatus.DRAFT,
    );
  });
});
