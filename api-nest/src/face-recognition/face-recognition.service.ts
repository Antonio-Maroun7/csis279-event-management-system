import { Injectable, NotFoundException } from '@nestjs/common';
import { EventsService } from '../events/events.service.js';
import {
  CheckInResult,
  RegistrationsService,
} from '../registrations/registrations.service.js';
import { CheckInByFaceDto, EnrollFaceDto } from './dto/face-photo.dto.js';
import {
  FaceProfileRecord,
  FaceProfilesRepository,
} from './face-profiles.repository.js';
import { FaceServiceClient } from './face-service.client.js';

/** A face check-in: the usual check-in answer plus how similar the face was. */
export interface FaceCheckInResult extends CheckInResult {
  /** 0-100: (1 - cosine distance) × 100, one decimal */
  similarity: number;
}

/**
 * Face-recognition check-in.
 *
 * WHO may act is decided here: any user manages their own face; only the
 * event's organizer (or events:manage_any) may use the camera at its door.
 * WHAT is allowed is decided by the database (migration 012): which attendee
 * matches, lookalikes, and every rule of a normal check-in.
 */
@Injectable()
export class FaceRecognitionService {
  /**
   * Creates the FaceRecognitionService; Nest provides the dependencies.
   * @param faceProfilesRepository the FaceProfilesRepository (injected by Nest)
   * @param faceServiceClient the FaceServiceClient (injected by Nest)
   * @param eventsService the EventsService (injected by Nest)
   * @param registrationsService the RegistrationsService (injected by Nest)
   */
  constructor(
    private readonly faceProfilesRepository: FaceProfilesRepository,
    private readonly faceServiceClient: FaceServiceClient,
    private readonly eventsService: EventsService,
    private readonly registrationsService: RegistrationsService,
  ) {}

  /**
   * @param userId the logged-in user
   * @returns their face profile, or null when face check-in is off
   */
  async findMine(userId: number): Promise<FaceProfileRecord | null> {
    return (await this.faceProfilesRepository.findByUserId(userId)) ?? null;
  }

  /**
   * Turns face check-in on (or replaces the photo). The photo itself is not kept.
   * @param userId the logged-in user
   * @param input the photo and the consent (the DTO requires consent: true)
   * @returns the saved profile
   * @throws BadRequestException (no face, several faces, unclear face) /
   *   ServiceUnavailableException (face service down)
   */
  async enroll(
    userId: number,
    input: EnrollFaceDto,
  ): Promise<FaceProfileRecord> {
    const embedding = await this.faceServiceClient.embed(input.image, true);
    return this.faceProfilesRepository.save(userId, embedding);
  }

  /**
   * Turns face check-in off and deletes the stored embedding.
   * @param userId the logged-in user
   * @returns true
   * @throws NotFoundException when face check-in was not on
   */
  async remove(userId: number): Promise<boolean> {
    const deleted = await this.faceProfilesRepository.remove(userId);
    if (!deleted) throw new NotFoundException('Face check-in is not on');
    return true;
  }

  /**
   * Checks in the attendee whose face is in the photo taken at the door.
   * The event is checked FIRST, so nobody can use the camera (and spend the
   * face service) on an event they don't manage.
   * @param userId the logged-in organizer (or events:manage_any)
   * @param input the event and the photo
   * @returns "<Name> checked in", the registration and the similarity (0-100)
   * @throws NotFoundException / ForbiddenException (not their event) /
   *   BadRequestException (no face in the photo) / NOT_FOUND (nobody matches) /
   *   CONFLICT (lookalikes, already checked in, cancelled) / SERVICE_UNAVAILABLE
   */
  async checkIn(
    userId: number,
    input: CheckInByFaceDto,
  ): Promise<FaceCheckInResult> {
    await this.eventsService.findManageable(input.eventId, userId);
    const embedding = await this.faceServiceClient.embed(input.image, false);
    const { registrationId, distance } =
      await this.faceProfilesRepository.checkInByFace(input.eventId, embedding);
    const result =
      await this.registrationsService.describeCheckIn(registrationId);
    return {
      ...result,
      similarity: Math.round((1 - distance) * 1000) / 10,
    };
  }
}
