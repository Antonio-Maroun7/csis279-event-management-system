import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventsService } from '../events/events.service.js';
import { RegistrationsService } from '../registrations/registrations.service.js';
import {
  FaceProfilesRepository,
  toVectorLiteral,
} from './face-profiles.repository.js';
import { FaceRecognitionService } from './face-recognition.service.js';
import { FACE_SERVICE_DOWN, FaceServiceClient } from './face-service.client.js';

const EMBEDDING = Array.from({ length: 512 }, (_, i) => (i === 0 ? 1 : 0));

/**
 * @returns the service with every dependency mocked, and a log of the call order
 */
const setup = () => {
  const order: string[] = [];
  const faceProfilesRepository = {
    findByUserId: vi.fn(),
    save: vi.fn().mockResolvedValue({ model: 'm' }),
    remove: vi.fn(),
    checkInByFace: vi.fn(() => {
      order.push('checkInByFace');
      return Promise.resolve({ registrationId: 5, distance: 0.05432 });
    }),
  };
  const faceServiceClient = {
    embed: vi.fn(() => {
      order.push('embed');
      return Promise.resolve(EMBEDDING);
    }),
  };
  const eventsService = {
    findManageable: vi.fn(() => {
      order.push('findManageable');
      return Promise.resolve({ id: 7 });
    }),
  };
  const registrationsService = {
    describeCheckIn: vi.fn().mockResolvedValue({
      message: 'Sara Haddad checked in',
      registration: {},
    }),
  };
  const service = new FaceRecognitionService(
    faceProfilesRepository as unknown as FaceProfilesRepository,
    faceServiceClient as unknown as FaceServiceClient,
    eventsService as unknown as EventsService,
    registrationsService as unknown as RegistrationsService,
  );
  return {
    service,
    order,
    faceProfilesRepository,
    faceServiceClient,
    eventsService,
  };
};

describe('FaceRecognitionService.checkIn', () => {
  it('checks the event FIRST, then asks the face service, then the database', async () => {
    const { service, order } = setup();
    await service.checkIn(3, { eventId: 7, image: 'abc' });
    expect(order).toEqual(['findManageable', 'embed', 'checkInByFace']);
  });

  it('never calls the face service for an event the user does not manage', async () => {
    const { service, eventsService, faceServiceClient } = setup();
    eventsService.findManageable.mockRejectedValue(new ForbiddenException());
    await expect(
      service.checkIn(3, { eventId: 7, image: 'abc' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(faceServiceClient.embed).not.toHaveBeenCalled();
  });

  it('answers the check-in message with the similarity: (1 - distance) × 100, one decimal', async () => {
    const { service, faceServiceClient } = setup();
    const result = await service.checkIn(3, { eventId: 7, image: 'abc' });
    expect(result).toMatchObject({
      message: 'Sara Haddad checked in',
      similarity: 94.6,
    });
    // at the door several faces may be in the picture: the largest is used
    expect(faceServiceClient.embed).toHaveBeenCalledWith('abc', false);
  });
});

describe('FaceRecognitionService enroll / remove', () => {
  it('enrolls with single_face = true and saves the embedding', async () => {
    const { service, faceServiceClient, faceProfilesRepository } = setup();
    await service.enroll(4, { image: 'abc', consent: true });
    expect(faceServiceClient.embed).toHaveBeenCalledWith('abc', true);
    expect(faceProfilesRepository.save).toHaveBeenCalledWith(4, EMBEDDING);
  });

  it('answers NOT_FOUND when there is no face to delete', async () => {
    const { service, faceProfilesRepository } = setup();
    faceProfilesRepository.remove.mockResolvedValue(false);
    await expect(service.remove(4)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('writes the embedding as a pgvector literal', () => {
    expect(toVectorLiteral([0.5, -0.25, 1])).toBe('[0.5,-0.25,1]');
  });
});

describe('FaceServiceClient', () => {
  const config = new ConfigService({
    FACE_SERVICE_URL: 'http://face.test',
    FACE_SERVICE_KEY: 'k',
  });
  const client = new FaceServiceClient(config);
  // the client logs why the service is down: keep the test output clean
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /**
   * @param status the HTTP status the fake service answers
   * @param body its JSON body
   */
  const answer = (status: number, body: unknown) =>
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })),
    );

  it('sends the key and returns the 512 numbers', async () => {
    answer(200, { embedding: EMBEDDING, faces: 1, probability: 0.99 });
    await expect(client.embed('abc', true)).resolves.toEqual(EMBEDDING);
    const [url, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0];
    expect(url).toBe('http://face.test/embeddings');
    expect(init.headers['X-Face-Service-Key']).toBe('k');
    expect(JSON.parse(init.body)).toEqual({ image: 'abc', single_face: true });
  });

  it('analyze also returns the head yaw (null when an older service sends none)', async () => {
    answer(200, {
      embedding: EMBEDDING,
      faces: 1,
      probability: 0.99,
      yaw: 0.31,
    });
    await expect(client.analyze('abc', true)).resolves.toEqual({
      embedding: EMBEDDING,
      yaw: 0.31,
    });
    answer(200, { embedding: EMBEDDING, faces: 1, probability: 0.99 });
    await expect(client.analyze('abc', true)).resolves.toEqual({
      embedding: EMBEDDING,
      yaw: null,
    });
  });

  it("turns a 422 into BAD_REQUEST with the service's message", async () => {
    answer(422, { detail: 'No face found in the photo' });
    const promise = client.embed('abc', true);
    await expect(promise).rejects.toBeInstanceOf(BadRequestException);
    await expect(promise).rejects.toThrow('No face found in the photo');
  });

  it.each([
    ['a 500', () => answer(500, {})],
    [
      'a 401 (wrong key)',
      () => answer(401, { detail: 'Invalid face service key' }),
    ],
    ['an answer without 512 numbers', () => answer(200, { embedding: [1, 2] })],
    [
      'an unreachable service',
      () =>
        vi.stubGlobal(
          'fetch',
          vi.fn().mockRejectedValue(new TypeError('fetch failed')),
        ),
    ],
    [
      'a timeout',
      () =>
        vi.stubGlobal(
          'fetch',
          vi
            .fn()
            .mockRejectedValue(new DOMException('timed out', 'TimeoutError')),
        ),
    ],
  ])(
    'turns %s into SERVICE_UNAVAILABLE "use the ticket code"',
    async (_name, arrange) => {
      arrange();
      const promise = client.embed('abc', false);
      await expect(promise).rejects.toBeInstanceOf(ServiceUnavailableException);
      await expect(promise).rejects.toThrow(FACE_SERVICE_DOWN);
    },
  );
});
