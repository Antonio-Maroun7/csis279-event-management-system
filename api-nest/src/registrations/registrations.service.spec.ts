import { NotFoundException } from '@nestjs/common';
import { EventsService } from '../events/events.service.js';
import { RegistrationsRepository } from './registrations.repository.js';
import { RegistrationsService } from './registrations.service.js';

/**
 * @returns the service with mocked repository and events service
 */
const setup = () => {
  const registrationsRepository = {
    findById: vi.fn(),
    cancel: vi.fn(),
    checkIn: vi.fn(),
  };
  const eventsService = {
    findManageable: vi.fn().mockResolvedValue({ id: 7 }),
  };
  const service = new RegistrationsService(
    registrationsRepository as unknown as RegistrationsRepository,
    eventsService as unknown as EventsService,
  );
  return { service, registrationsRepository, eventsService };
};

describe('RegistrationsService.cancel', () => {
  it("answers NOT_FOUND for someone else's registration (it doesn't exist for them)", async () => {
    const { service, registrationsRepository } = setup();
    registrationsRepository.findById.mockResolvedValue({ id: 5, userId: 99 });

    await expect(service.cancel(4, 5)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.cancel(4, 5)).rejects.toThrow(
      'Registration not found',
    );
    expect(registrationsRepository.cancel).not.toHaveBeenCalled();
  });

  it("cancels the owner's registration and returns it", async () => {
    const { service, registrationsRepository } = setup();
    registrationsRepository.findById
      .mockResolvedValueOnce({ id: 5, userId: 4, status: 'confirmed' })
      .mockResolvedValueOnce({ id: 5, userId: 4, status: 'cancelled' });

    await expect(service.cancel(4, 5)).resolves.toMatchObject({
      status: 'cancelled',
    });
    expect(registrationsRepository.cancel).toHaveBeenCalledWith(5);
  });
});

describe('RegistrationsService check-in', () => {
  it('describeCheckIn says "<First> <Last> checked in"', async () => {
    const { service, registrationsRepository } = setup();
    const registration = { id: 5, firstName: 'Sara', lastName: 'Haddad' };
    registrationsRepository.findById.mockResolvedValue(registration);

    await expect(service.describeCheckIn(5)).resolves.toEqual({
      message: 'Sara Haddad checked in',
      registration,
    });
  });

  it('checkIn asks who manages the event BEFORE checking the ticket in', async () => {
    const { service, registrationsRepository, eventsService } = setup();
    const order: string[] = [];
    eventsService.findManageable.mockImplementation(() => {
      order.push('findManageable');
      return Promise.resolve({ id: 7 });
    });
    registrationsRepository.checkIn.mockImplementation(() => {
      order.push('checkIn');
      return Promise.resolve(5);
    });
    registrationsRepository.findById.mockResolvedValue({
      firstName: 'A',
      lastName: 'B',
    });

    await service.checkIn(3, { eventId: 7, ticketCode: 'EVT-AAAAAAA' });
    expect(order).toEqual(['findManageable', 'checkIn']);
  });

  it('does not check anything in when the user cannot manage the event', async () => {
    const { service, registrationsRepository, eventsService } = setup();
    eventsService.findManageable.mockRejectedValue(
      new NotFoundException('Event not found'),
    );

    await expect(
      service.checkIn(3, { eventId: 7, ticketCode: 'EVT-AAAAAAA' }),
    ).rejects.toThrow('Event not found');
    expect(registrationsRepository.checkIn).not.toHaveBeenCalled();
  });
});
