import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module.js';
import { RegistrationsModule } from '../registrations/registrations.module.js';
import { FaceProfilesRepository } from './face-profiles.repository.js';
import { FaceServiceClient } from './face-service.client.js';
import { FaceRecognitionService } from './face-recognition.service.js';
import { FaceRecognitionResolver } from './graphql/face-recognition.resolver.js';

/**
 * Face-recognition check-in (migration 012 + the Python face service).
 * Uses EventsService (who manages an event) and RegistrationsService (the
 * "<Name> checked in" answer). The face service is optional: without it only
 * these operations answer SERVICE_UNAVAILABLE.
 */
@Module({
  imports: [EventsModule, RegistrationsModule],
  providers: [
    FaceRecognitionService,
    FaceProfilesRepository,
    FaceServiceClient,
    FaceRecognitionResolver,
  ],
})
export class FaceRecognitionModule {}
