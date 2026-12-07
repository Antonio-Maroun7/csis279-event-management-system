import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { EventsModule } from '../events/events.module.js';
import { RegistrationsModule } from '../registrations/registrations.module.js';
import { UsersModule } from '../users/users.module.js';
import { FaceLoginService } from './face-login.service.js';
import { FaceProfilesRepository } from './face-profiles.repository.js';
import { FaceServiceClient } from './face-service.client.js';
import { FaceRecognitionService } from './face-recognition.service.js';
import { FaceLoginResolver } from './graphql/face-login.resolver.js';
import { FaceRecognitionResolver } from './graphql/face-recognition.resolver.js';

/**
 * Face-recognition check-in (migration 012 + the Python face service).
 * Uses EventsService (who manages an event) and RegistrationsService (the
 * "<Name> checked in" answer). The face service is optional: without it only
 * these operations answer SERVICE_UNAVAILABLE.
 * Also "sign in with face" (migration 016): FaceLoginService uses AuthService
 * (session or 2FA step), the per-email lockout and UsersRepository.
 */
@Module({
  imports: [EventsModule, RegistrationsModule, AuthModule, UsersModule],
  providers: [
    FaceRecognitionService,
    FaceProfilesRepository,
    FaceServiceClient,
    FaceRecognitionResolver,
    FaceLoginService,
    FaceLoginResolver,
  ],
})
export class FaceRecognitionModule {}
