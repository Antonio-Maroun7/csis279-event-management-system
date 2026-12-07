import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomInt, randomUUID } from 'node:crypto';
import { AuthPayload, AuthService } from '../auth/auth.service.js';
import { LoginAttemptsRepository } from '../auth/login-attempts.repository.js';
import { verifyPassword } from '../common/passwords.js';
import { UsersRepository } from '../users/users.repository.js';
import { FaceLoginDto, SetFaceLoginDto } from './dto/face-login.dto.js';
import {
  FaceProfileRecord,
  FaceProfilesRepository,
} from './face-profiles.repository.js';
import { FaceServiceClient } from './face-service.client.js';

/** The ONE message of every face sign-in failure: it never says why. */
export const FACE_LOGIN_FAILED =
  'Face sign-in failed. Try again or use your password.';

/**
 * The photos were fine and the account was never looked at, but the head turn
 * asked by the challenge was not seen. Saying so reveals nothing about the
 * account (the same for every email), and tells the user what to do.
 */
export const FACE_LOGIN_TURN_NOT_SEEN =
  'We could not see your head turn. Look straight at the camera for photo 1, then turn your head clearly to the side shown for photo 2.';

/** The challenge was too old or already used (e.g. the page stayed open): start again. */
export const FACE_LOGIN_CHALLENGE_EXPIRED =
  'The face sign-in took too long. Please start again.';

/**
 * Largest cosine distance for the frontal photo. Webcam photos taken on
 * another day, in another light, of the same person are often 0.25–0.35 from
 * the enrolled one with FaceNet, so 0.30 refused real users; 0.35 is still
 * stricter than the door check-in (0.40).
 */
export const FACE_LOGIN_MAX_DISTANCE = 0.35;

/** The turned photo is naturally farther from the enrolled (frontal) face. */
export const FACE_LOGIN_TURNED_MAX_DISTANCE = 0.45;

/**
 * |yaw| at most this for photo 1 ("looking at the camera"). A laptop camera
 * above the screen sees a face that looks at the screen a little from the side:
 * 0.15 was too strict.
 */
export const FRONTAL_MAX_YAW = 0.25;

/**
 * The head must turn by at least this much between photo 1 and photo 2, in
 * the asked direction. Measured as a CHANGE of yaw (not an absolute value), so
 * it works even when photo 1 is a little off-centre; a "slight" turn of about
 * 15° already gives ~0.15–0.2.
 */
export const MIN_YAW_CHANGE = 0.12;

/** How long a liveness challenge is valid. */
export const CHALLENGE_TTL_SECONDS = 120;

/** The direction the user must turn their head to (their own left / right). */
export type FaceDirection = 'LEFT' | 'RIGHT';

/** What a challenge token carries. */
export interface FaceChallengePayload {
  purpose: 'face-challenge';
  /** unique id: the token can be used once (face_login_challenges) */
  jti: string;
  direction: FaceDirection;
  exp?: number;
}

/** The answer of faceLoginChallenge. */
export interface FaceLoginChallenge {
  challengeToken: string;
  direction: FaceDirection;
  expiresInSeconds: number;
}

/**
 * "Sign in with face": an optional, opt-in second way to sign in.
 *
 * - 1:1 verification: the user types their email, the database compares the
 *   photo ONLY with that account's enrolled face (verify_face_login, 0.30),
 *   never searching among all faces; face sign-in must be turned on (with the
 *   password) in Security settings.
 * - Basic liveness (challenge–response): a short-lived signed challenge asks
 *   to turn the head LEFT or RIGHT; photo 1 must be frontal, photo 2 turned
 *   that way (yaw from the face landmarks), both the same account; the
 *   challenge works once. This stops a printed photo, NOT a video replay or
 *   a 3D mask: a demo-level check.
 * - Every attempt goes through the per-email lockout (migration 016), 2FA
 *   still applies, and every failure answers the same generic message.
 */
@Injectable()
export class FaceLoginService {
  private readonly logger = new Logger(FaceLoginService.name);
  /** FACE_LOGIN_DEBUG=true in api-nest/.env: log the measured yaw and distances of each refusal. */
  private readonly debug: boolean;

  /**
   * Creates the FaceLoginService; Nest provides the dependencies.
   * @param faceServiceClient the FaceServiceClient (injected by Nest)
   * @param faceProfilesRepository the FaceProfilesRepository (injected by Nest)
   * @param loginAttempts the per-email lockout (injected by Nest)
   * @param authService the AuthService: session or 2FA step, like the password login
   * @param usersRepository the UsersRepository (injected by Nest)
   * @param jwtService signs and checks the challenge tokens (same key as the sessions)
   * @param config reads FACE_LOGIN_DEBUG
   */
  constructor(
    private readonly faceServiceClient: FaceServiceClient,
    private readonly faceProfilesRepository: FaceProfilesRepository,
    private readonly loginAttempts: LoginAttemptsRepository,
    private readonly authService: AuthService,
    private readonly usersRepository: UsersRepository,
    private readonly jwtService: JwtService,
    config: ConfigService,
  ) {
    this.debug = config.get<string>('FACE_LOGIN_DEBUG') === 'true';
  }

  /**
   * A new liveness challenge: turn the head LEFT or RIGHT (random).
   * @returns a signed token (2 minutes, one use) and the direction
   */
  async challenge(): Promise<FaceLoginChallenge> {
    const direction: FaceDirection = randomInt(2) === 0 ? 'LEFT' : 'RIGHT';
    const payload: FaceChallengePayload = {
      purpose: 'face-challenge',
      jti: randomUUID(),
      direction,
    };
    return {
      challengeToken: await this.jwtService.signAsync(payload, {
        expiresIn: CHALLENGE_TTL_SECONDS,
      }),
      direction,
      expiresInSeconds: CHALLENGE_TTL_SECONDS,
    };
  }

  /**
   * Signs in with the face. The order matters:
   * 1. the face service analyzes both photos BEFORE anything about the
   *    account is looked up (similar timing for every email; a photo problem
   *    like "No face found in the photo" doesn't depend on the account);
   * 2. login_attempt_begin on the typed email (EM429 when locked);
   * 3. the challenge token (valid, used once), the liveness rules, and the
   *    1:1 comparison of both photos with that account's face;
   * 4. like the password login: the 2FA step, or a session.
   *
   * @param input the email, the challenge token and the two photos
   * @returns exactly what login returns: a session, or requiresTwoFactor + twoFactorToken
   * @throws UnauthorizedException FACE_LOGIN_FAILED for every account-related failure
   *   (unknown email, no face, face sign-in off, other face, failed liveness, bad challenge)
   * @throws BadRequestException a photo problem from the face service ("No face found in the photo"...)
   * @throws ServiceUnavailableException the face service is down
   * @throws DatabaseError EM429 → TOO_MANY_REQUESTS while the email is locked
   */
  async login(input: FaceLoginDto): Promise<AuthPayload> {
    const [front, turned] = await Promise.all([
      this.faceServiceClient.analyze(input.frontImage, true),
      this.faceServiceClient.analyze(input.turnedImage, true),
    ]);

    await this.loginAttempts.begin(input.email);

    // the challenge and the head turn don't depend on the account: their
    // messages may be precise (the attempt was still counted by begin)
    const challenge = await this.useChallenge(input.challengeToken);
    if (!challenge) {
      this.logger.warn('Face sign-in refused: challenge expired or reused');
      throw new UnauthorizedException(FACE_LOGIN_CHALLENGE_EXPIRED);
    }
    if (!isLive(front.yaw, turned.yaw, challenge.direction)) {
      this.logger.warn(
        `Face sign-in refused: head turn not seen (asked ${challenge.direction}, ` +
          `yaw photo 1 ${formatYaw(front.yaw)}, photo 2 ${formatYaw(turned.yaw)})`,
      );
      throw new UnauthorizedException(FACE_LOGIN_TURN_NOT_SEEN);
    }

    const [frontUser, turnedUser] = await Promise.all([
      this.faceProfilesRepository.verifyFaceLogin(
        input.email,
        front.embedding,
        FACE_LOGIN_MAX_DISTANCE,
      ),
      this.faceProfilesRepository.verifyFaceLogin(
        input.email,
        turned.embedding,
        FACE_LOGIN_TURNED_MAX_DISTANCE,
      ),
    ]);
    // both photos must be the face of that same account
    if (frontUser === null || frontUser !== turnedUser) {
      await this.logNoMatch(input.email, front.embedding, turned.embedding);
      throw new UnauthorizedException(FACE_LOGIN_FAILED);
    }

    const user = await this.usersRepository.findByEmailWithSecrets(input.email);
    if (!user || user.id !== frontUser) {
      throw new UnauthorizedException(FACE_LOGIN_FAILED);
    }
    return this.authService.completeFirstFactor(input.email, user);
  }

  /**
   * Turns "sign in with face" on (the current password is required: a stolen
   * session alone must not be enough) or off (no password: turning a way to
   * sign in OFF is always safe). The password check goes through the
   * per-email lockout like a login.
   * @param userId the logged-in user
   * @param input enabled, and the password when turning it on
   * @returns the updated face profile
   * @throws NotFoundException when no face is enrolled
   * @throws BadRequestException when the password is missing or wrong
   * @throws DatabaseError EM429 → TOO_MANY_REQUESTS while the email is locked
   */
  async setFaceLogin(
    userId: number,
    input: SetFaceLoginDto,
  ): Promise<FaceProfileRecord> {
    const profile = await this.faceProfilesRepository.findByUserId(userId);
    if (!profile) {
      throw new NotFoundException('Enroll your face first (Face check-in)');
    }

    if (input.enabled) {
      if (!input.password) {
        throw new BadRequestException(
          'Your password is required to turn on sign in with face',
        );
      }
      const account = await this.usersRepository.findById(userId);
      const email = account!.email;
      await this.loginAttempts.begin(email);
      const withSecrets =
        await this.usersRepository.findByEmailWithSecrets(email);
      if (
        !withSecrets ||
        !(await verifyPassword(input.password, withSecrets.passwordHash))
      ) {
        // counted by begin
        throw new BadRequestException('Your password is not correct');
      }
      // right password, but no new session: give the attempt back
      await this.loginAttempts.release(email);
    }

    return (await this.faceProfilesRepository.setFaceLogin(
      userId,
      input.enabled,
    ))!;
  }

  /**
   * Server-side log of an account-related refusal. The client only ever gets
   * the generic message; with FACE_LOGIN_DEBUG=true the log also shows the
   * distances to the enrolled face (never the email: only whether a face
   * profile with face sign-in on was found), to tune the thresholds.
   * @param email the typed email
   * @param frontEmbedding the embedding of photo 1
   * @param turnedEmbedding the embedding of photo 2
   * @returns when the log is written
   */
  private async logNoMatch(
    email: string,
    frontEmbedding: number[],
    turnedEmbedding: number[],
  ): Promise<void> {
    if (!this.debug) {
      this.logger.warn('Face sign-in refused: no match for this account');
      return;
    }
    const [front, turned] = await Promise.all([
      this.faceProfilesRepository.faceLoginDistance(email, frontEmbedding),
      this.faceProfilesRepository.faceLoginDistance(email, turnedEmbedding),
    ]);
    if (front === null) {
      this.logger.warn(
        'Face sign-in refused: no enrolled face with "Sign in with face" turned on for this email',
      );
      return;
    }
    this.logger.warn(
      `Face sign-in refused: distance photo 1 ${front.toFixed(3)} (max ${FACE_LOGIN_MAX_DISTANCE}), ` +
        `photo 2 ${turned?.toFixed(3)} (max ${FACE_LOGIN_TURNED_MAX_DISTANCE})`,
    );
  }

  /**
   * Checks a challenge token and marks it used (one use only).
   * @param token the challengeToken of faceLoginChallenge
   * @returns its payload, or null when it is invalid, expired, not a challenge, or already used
   */
  private async useChallenge(
    token: string,
  ): Promise<FaceChallengePayload | null> {
    let payload: FaceChallengePayload;
    try {
      payload = await this.jwtService.verifyAsync<FaceChallengePayload>(token);
    } catch {
      return null;
    }
    if (
      payload.purpose !== 'face-challenge' ||
      !payload.jti ||
      !['LEFT', 'RIGHT'].includes(payload.direction)
    ) {
      return null;
    }
    const expiresAt = new Date((payload.exp ?? 0) * 1000);
    const firstUse = await this.faceProfilesRepository.useChallenge(
      payload.jti,
      expiresAt,
    );
    return firstUse ? payload : null;
  }
}

/**
 * The liveness rules of the challenge: photo 1 roughly frontal, and the head
 * turned by at least MIN_YAW_CHANGE between photo 1 and photo 2, in the asked
 * direction. The yaw is > 0 when the person turned to THEIR left (see
 * face-service estimate_yaw), so LEFT means the yaw grows, RIGHT that it drops.
 * @param frontYaw the yaw of photo 1
 * @param turnedYaw the yaw of photo 2
 * @param direction the direction asked by the challenge
 * @returns true when both photos follow the challenge
 */
export const isLive = (
  frontYaw: number | null,
  turnedYaw: number | null,
  direction: FaceDirection,
): boolean => {
  if (frontYaw === null || turnedYaw === null) return false;
  if (Math.abs(frontYaw) > FRONTAL_MAX_YAW) return false;
  const change = turnedYaw - frontYaw;
  return direction === 'LEFT'
    ? change >= MIN_YAW_CHANGE
    : change <= -MIN_YAW_CHANGE;
};

/**
 * @param yaw a yaw from the face service, or null
 * @returns it with 2 decimals, for the logs
 */
const formatYaw = (yaw: number | null): string =>
  yaw === null ? 'none' : yaw.toFixed(2);
