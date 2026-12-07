import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from '../auth/auth.service.js';
import { LoginAttemptsRepository } from '../auth/login-attempts.repository.js';
import { hashPassword } from '../common/passwords.js';
import { UsersRepository } from '../users/users.repository.js';
import {
  FACE_LOGIN_CHALLENGE_EXPIRED,
  FACE_LOGIN_FAILED,
  FACE_LOGIN_MAX_DISTANCE,
  FACE_LOGIN_TURNED_MAX_DISTANCE,
  FaceLoginService,
  FACE_LOGIN_TURN_NOT_SEEN,
  isLive,
  type FaceDirection,
} from './face-login.service.js';
import { FaceProfilesRepository } from './face-profiles.repository.js';
import { FaceServiceClient } from './face-service.client.js';

const jwt = new JwtService({ secret: 'unit-test-secret' });
const FRONT = Array.from({ length: 512 }, (_, i) => (i === 0 ? 1 : 0));
const TURNED = Array.from({ length: 512 }, (_, i) => (i === 1 ? 1 : 0));

/** What the face service "sees" in each test photo. */
const PHOTOS: Record<string, { embedding: number[]; yaw: number | null }> = {
  front: { embedding: FRONT, yaw: 0.03 },
  left: { embedding: TURNED, yaw: 0.32 },
  right: { embedding: TURNED, yaw: -0.33 },
  alreadyTurned: { embedding: FRONT, yaw: 0.35 },
  noLandmarks: { embedding: FRONT, yaw: null },
};

/**
 * The service with every dependency mocked, and a log of the call order.
 * @param options user: what the lookup finds; matchUserId: what verify_face_login answers
 * @returns the service, the order log and the mocks
 */
const setup = (
  options: {
    twoFactorEnabled?: boolean;
    matchUserId?: number | null;
    firstUse?: boolean;
  } = {},
) => {
  const order: string[] = [];
  const user = {
    id: 4,
    email: 'a@x.com',
    twoFactorEnabled: options.twoFactorEnabled ?? false,
  };
  const faceServiceClient = {
    analyze: vi.fn((image: string) => {
      order.push(`analyze:${image}`);
      if (image === 'twoPeople') {
        return Promise.reject(
          new BadRequestException(
            'More than one face in the photo: only you should be in front of the camera',
          ),
        );
      }
      return Promise.resolve(PHOTOS[image]);
    }),
  };
  const faceProfilesRepository = {
    findByUserId: vi.fn().mockResolvedValue({ userId: 4 }),
    setFaceLogin: vi.fn((userId: number, enabled: boolean) =>
      Promise.resolve({ userId, faceLoginEnabled: enabled }),
    ),
    useChallenge: vi.fn(() => {
      order.push('useChallenge');
      return Promise.resolve(options.firstUse ?? true);
    }),
    verifyFaceLogin: vi.fn(
      (email: string, _embedding: number[], max: number) => {
        order.push(`verifyFaceLogin:${email}:${max}`);
        return Promise.resolve(
          options.matchUserId === undefined ? 4 : options.matchUserId,
        );
      },
    ),
  };
  const loginAttempts = {
    begin: vi.fn((email: string) => {
      order.push(`begin:${email}`);
      return Promise.resolve(1);
    }),
    release: vi.fn((email: string) => {
      order.push(`release:${email}`);
      return Promise.resolve();
    }),
    succeeded: vi.fn(),
  };
  const authService = {
    completeFirstFactor: vi.fn((email: string) => {
      order.push(`completeFirstFactor:${email}`);
      return Promise.resolve({ token: 'session', requiresTwoFactor: false });
    }),
  };
  const usersRepository = {
    findByEmailWithSecrets: vi.fn(() => {
      order.push('findByEmailWithSecrets');
      return Promise.resolve(user);
    }),
    findById: vi.fn().mockResolvedValue(user),
  };
  const service = new FaceLoginService(
    faceServiceClient as unknown as FaceServiceClient,
    faceProfilesRepository as unknown as FaceProfilesRepository,
    loginAttempts as unknown as LoginAttemptsRepository,
    authService as unknown as AuthService,
    usersRepository as unknown as UsersRepository,
    jwt,
    { get: () => undefined } as unknown as ConfigService,
  );
  return {
    service,
    order,
    user,
    faceServiceClient,
    faceProfilesRepository,
    loginAttempts,
    authService,
    usersRepository,
  };
};

/**
 * @param direction the direction of the challenge
 * @returns a valid challenge token
 */
const challengeFor = (direction: FaceDirection) =>
  jwt.signAsync(
    { purpose: 'face-challenge', jti: crypto.randomUUID(), direction },
    { expiresIn: 120 },
  );

describe('FaceLoginService.challenge', () => {
  it('signs a 2-minute, one-use challenge with a random LEFT/RIGHT direction', async () => {
    const { service } = setup();
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const challenge = await service.challenge();
      const payload = jwt.decode<{
        purpose: string;
        jti: string;
        direction: string;
        exp: number;
        iat: number;
      }>(challenge.challengeToken);
      expect(payload).toMatchObject({
        purpose: 'face-challenge',
        direction: challenge.direction,
      });
      expect(payload.jti).toMatch(/^[0-9a-f-]{36}$/);
      expect(payload.exp - payload.iat).toBe(120);
      expect(challenge.expiresInSeconds).toBe(120);
      seen.add(challenge.direction);
    }
    expect([...seen].sort()).toEqual(['LEFT', 'RIGHT']);
  });
});

describe('FaceLoginService.login', () => {
  it('analyzes both photos first, then the lockout, the challenge, the 1:1 match, then the same end as the password login', async () => {
    const { service, order } = setup();
    const result = await service.login({
      email: 'A@x.com',
      challengeToken: await challengeFor('LEFT'),
      frontImage: 'front',
      turnedImage: 'left',
    });
    expect(result).toMatchObject({ token: 'session' });
    expect(order).toEqual([
      'analyze:front',
      'analyze:left',
      'begin:A@x.com',
      'useChallenge',
      `verifyFaceLogin:A@x.com:${FACE_LOGIN_MAX_DISTANCE}`,
      `verifyFaceLogin:A@x.com:${FACE_LOGIN_TURNED_MAX_DISTANCE}`,
      'findByEmailWithSecrets',
      'completeFirstFactor:A@x.com',
    ]);
  });

  it('works for RIGHT too (the yaw sign follows the direction)', async () => {
    const { service } = setup();
    await expect(
      service.login({
        email: 'a@x.com',
        challengeToken: await challengeFor('RIGHT'),
        frontImage: 'front',
        turnedImage: 'right',
      }),
    ).resolves.toMatchObject({ token: 'session' });
  });

  it('2FA on: the shared end gives the 2FA step, exactly like the password login', async () => {
    const { service, authService, user } = setup({ twoFactorEnabled: true });
    authService.completeFirstFactor.mockResolvedValueOnce({
      token: null,
      requiresTwoFactor: true,
    });
    await expect(
      service.login({
        email: 'a@x.com',
        challengeToken: await challengeFor('LEFT'),
        frontImage: 'front',
        turnedImage: 'left',
      }),
    ).resolves.toMatchObject({ token: null, requiresTwoFactor: true });
    expect(authService.completeFirstFactor).toHaveBeenCalledWith(
      'a@x.com',
      user,
    );
  });

  /**
   * Expects a refused face sign-in, with the attempt counted (begin, nothing after it reset).
   * @param run the login to try
   * @param context the setup used
   * @param message the expected message: the generic one for everything about
   *   the account; a precise one for the challenge and the head turn, which
   *   don't depend on the account
   */
  const expectGenericFailure = async (
    run: Promise<unknown>,
    context: ReturnType<typeof setup>,
    message: string = FACE_LOGIN_FAILED,
  ) => {
    await expect(run).rejects.toThrow(new UnauthorizedException(message));
    expect(context.loginAttempts.begin).toHaveBeenCalledTimes(1);
    expect(context.loginAttempts.release).not.toHaveBeenCalled();
    expect(context.loginAttempts.succeeded).not.toHaveBeenCalled();
    expect(context.authService.completeFirstFactor).not.toHaveBeenCalled();
  };

  it('unknown email / face sign-in off / another face: the same generic failure (no enumeration)', async () => {
    const context = setup({ matchUserId: null });
    await expectGenericFailure(
      context.service.login({
        email: 'nobody@x.com',
        challengeToken: await challengeFor('LEFT'),
        frontImage: 'front',
        turnedImage: 'left',
      }),
      context,
    );
    // the face service ran before anything about the account was looked up
    expect(context.order.slice(0, 3)).toEqual([
      'analyze:front',
      'analyze:left',
      'begin:nobody@x.com',
    ]);
  });

  it('the turned photo must be the same account as the frontal one', async () => {
    const context = setup();
    context.faceProfilesRepository.verifyFaceLogin
      .mockResolvedValueOnce(4)
      .mockResolvedValueOnce(null);
    await expectGenericFailure(
      context.service.login({
        email: 'a@x.com',
        challengeToken: await challengeFor('LEFT'),
        frontImage: 'front',
        turnedImage: 'left',
      }),
      context,
    );
  });

  it('liveness: turned the wrong way → "head turn not seen"', async () => {
    const context = setup();
    await expectGenericFailure(
      context.service.login({
        email: 'a@x.com',
        challengeToken: await challengeFor('RIGHT'),
        frontImage: 'front',
        turnedImage: 'left',
      }),
      context,
      FACE_LOGIN_TURN_NOT_SEEN,
    );
    expect(
      context.faceProfilesRepository.verifyFaceLogin,
    ).not.toHaveBeenCalled();
  });

  it('liveness: the same frontal photo twice (a printed photo) → "head turn not seen"', async () => {
    const context = setup();
    await expectGenericFailure(
      context.service.login({
        email: 'a@x.com',
        challengeToken: await challengeFor('LEFT'),
        frontImage: 'front',
        turnedImage: 'front',
      }),
      context,
      FACE_LOGIN_TURN_NOT_SEEN,
    );
  });

  it('liveness: photo 1 already turned (not frontal) → "head turn not seen"', async () => {
    const context = setup();
    await expectGenericFailure(
      context.service.login({
        email: 'a@x.com',
        challengeToken: await challengeFor('LEFT'),
        frontImage: 'alreadyTurned',
        turnedImage: 'left',
      }),
      context,
      FACE_LOGIN_TURN_NOT_SEEN,
    );
  });

  it('two people in a photo: the photo error is shown, and nothing about the account is touched', async () => {
    const context = setup();
    await expect(
      context.service.login({
        email: 'a@x.com',
        challengeToken: await challengeFor('LEFT'),
        frontImage: 'front',
        turnedImage: 'twoPeople',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(context.loginAttempts.begin).not.toHaveBeenCalled();
    expect(
      context.usersRepository.findByEmailWithSecrets,
    ).not.toHaveBeenCalled();
  });

  it('an expired challenge → "took too long"', async () => {
    const context = setup();
    const expired = await jwt.signAsync({
      purpose: 'face-challenge',
      jti: crypto.randomUUID(),
      direction: 'LEFT',
      exp: Math.floor(Date.now() / 1000) - 5,
    });
    await expectGenericFailure(
      context.service.login({
        email: 'a@x.com',
        challengeToken: expired,
        frontImage: 'front',
        turnedImage: 'left',
      }),
      context,
      FACE_LOGIN_CHALLENGE_EXPIRED,
    );
    expect(context.faceProfilesRepository.useChallenge).not.toHaveBeenCalled();
  });

  it('a reused challenge (jti already used) → "took too long"', async () => {
    const context = setup({ firstUse: false });
    await expectGenericFailure(
      context.service.login({
        email: 'a@x.com',
        challengeToken: await challengeFor('LEFT'),
        frontImage: 'front',
        turnedImage: 'left',
      }),
      context,
      FACE_LOGIN_CHALLENGE_EXPIRED,
    );
  });

  it('a token that is not a challenge (e.g. a 2FA token) or is forged → "took too long"', async () => {
    for (const token of [
      await jwt.signAsync({ sub: 4, purpose: '2fa' }),
      await new JwtService({ secret: 'other' }).signAsync({
        purpose: 'face-challenge',
        jti: crypto.randomUUID(),
        direction: 'LEFT',
      }),
      'not-a-token',
    ]) {
      const context = setup();
      await expectGenericFailure(
        context.service.login({
          email: 'a@x.com',
          challengeToken: token,
          frontImage: 'front',
          turnedImage: 'left',
        }),
        context,
        FACE_LOGIN_CHALLENGE_EXPIRED,
      );
    }
  });

  it('a locked email (EM429) is refused before the challenge and the match', async () => {
    const context = setup();
    const locked = new Error('Too many failed sign-in attempts');
    context.loginAttempts.begin.mockRejectedValueOnce(locked);
    await expect(
      context.service.login({
        email: 'a@x.com',
        challengeToken: await challengeFor('LEFT'),
        frontImage: 'front',
        turnedImage: 'left',
      }),
    ).rejects.toBe(locked);
    expect(context.faceProfilesRepository.useChallenge).not.toHaveBeenCalled();
    expect(
      context.faceProfilesRepository.verifyFaceLogin,
    ).not.toHaveBeenCalled();
  });
});

describe('isLive (the challenge rules)', () => {
  it.each([
    [0.03, 0.32, 'LEFT', true],
    [-0.1, -0.3, 'RIGHT', true],
    // a "slight" turn from a slightly off-centre photo 1 is enough (change ≥ 0.12)
    [0.12, 0.26, 'LEFT', true],
    [-0.05, -0.18, 'RIGHT', true],
    [0.03, -0.32, 'LEFT', false],
    [0.03, 0.32, 'RIGHT', false],
    // photo 1 not frontal
    [0.3, 0.5, 'LEFT', false],
    // the head barely moved (a printed photo held still)
    [0.03, 0.1, 'LEFT', false],
    [0.05, 0.05, 'LEFT', false],
    [null, 0.4, 'LEFT', false],
    [0.0, null, 'RIGHT', false],
  ] as const)(
    'front %s, turned %s, %s → %s',
    (front, turned, direction, live) => {
      expect(isLive(front, turned, direction)).toBe(live);
    },
  );
});

describe('FaceLoginService.setFaceLogin', () => {
  /**
   * @returns the setup, with an account whose password is Right123
   */
  const withPassword = async () => {
    const context = setup();
    context.usersRepository.findByEmailWithSecrets.mockResolvedValue({
      ...context.user,
      passwordHash: await hashPassword('Right123'),
    });
    return context;
  };

  it('needs an enrolled face', async () => {
    const context = setup();
    context.faceProfilesRepository.findByUserId.mockResolvedValueOnce(
      undefined,
    );
    await expect(
      context.service.setFaceLogin(4, { enabled: false }),
    ).rejects.toThrow(NotFoundException);
  });

  it('turning it on needs the password', async () => {
    const context = setup();
    await expect(
      context.service.setFaceLogin(4, { enabled: true }),
    ).rejects.toThrow('Your password is required to turn on sign in with face');
    expect(context.faceProfilesRepository.setFaceLogin).not.toHaveBeenCalled();
  });

  it('a wrong password is counted by the lockout and refused (BAD_REQUEST, the session stays)', async () => {
    const context = await withPassword();
    await expect(
      context.service.setFaceLogin(4, { enabled: true, password: 'Wrong123' }),
    ).rejects.toThrow(new BadRequestException('Your password is not correct'));
    expect(context.loginAttempts.begin).toHaveBeenCalledWith('a@x.com');
    expect(context.loginAttempts.release).not.toHaveBeenCalled();
    expect(context.faceProfilesRepository.setFaceLogin).not.toHaveBeenCalled();
  });

  it('the right password turns it on and gives the attempt back', async () => {
    const context = await withPassword();
    await expect(
      context.service.setFaceLogin(4, { enabled: true, password: 'Right123' }),
    ).resolves.toEqual({ userId: 4, faceLoginEnabled: true });
    expect(context.loginAttempts.release).toHaveBeenCalledWith('a@x.com');
  });

  it('turning it off needs no password', async () => {
    const context = setup();
    await expect(
      context.service.setFaceLogin(4, { enabled: false }),
    ).resolves.toEqual({ userId: 4, faceLoginEnabled: false });
    expect(context.loginAttempts.begin).not.toHaveBeenCalled();
  });
});
