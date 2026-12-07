import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { DatabaseError } from 'sequelize';
import { hashPassword } from '../common/passwords.js';
import { PermissionsRepository } from '../permissions/permissions.repository.js';
import { UsersRepository } from '../users/users.repository.js';
import { UsersService } from '../users/users.service.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { LoginAttemptsRepository } from './login-attempts.repository.js';

const jwt = new JwtService({ secret: 'unit-test-secret' });

/**
 * A GraphQL ExecutionContext around a request.
 * @param authorization the Authorization header
 * @returns the context AuthGuard receives
 */
const contextWith = (authorization?: string): ExecutionContext => {
  const args = [{}, {}, { req: { headers: { authorization } } }, {}];
  return {
    getType: () => 'graphql',
    getArgs: () => args,
    getArgByIndex: (index: number) => args[index],
    getHandler: () => () => undefined,
    getClass: () => class {},
  } as unknown as ExecutionContext;
};

/**
 * @param passwordChangedAt when the user's password last changed (undefined: account deleted)
 * @returns the guard of a private operation
 */
const guardFor = (passwordChangedAt: Date | undefined) =>
  new AuthGuard(
    { getAllAndOverride: () => false } as unknown as Reflector,
    jwt,
    {
      findPasswordChangedAt: vi.fn().mockResolvedValue(passwordChangedAt),
    } as unknown as UsersRepository,
  );

/** What login_attempt_begin raises while an email is locked. */
const LOCKED = new DatabaseError(
  Object.assign(
    new Error(
      'Too many failed sign-in attempts. Please try again in 15 minutes.',
    ),
    { code: 'EM429', sql: 'SELECT 1' },
  ),
);

describe('AuthService.login', () => {
  /** The order of the lockout and repository calls of the last service. */
  let order: string[] = [];

  /**
   * A lockout mock that logs its calls.
   * @param locked true: begin raises EM429 like a locked email
   * @returns the mocked LoginAttemptsRepository
   */
  const lockout = (locked = false) => ({
    begin: vi.fn((email: string) => {
      order.push(`begin:${email}`);
      return locked ? Promise.reject(LOCKED) : Promise.resolve(1);
    }),
    release: vi.fn((email: string) => {
      order.push(`release:${email}`);
      return Promise.resolve();
    }),
    succeeded: vi.fn((email: string) => {
      order.push(`succeeded:${email}`);
      return Promise.resolve();
    }),
  });

  /**
   * @param user what the repository finds for the email
   * @param attempts the lockout mock
   * @returns the service
   */
  const serviceWith = (user: unknown, attempts = lockout()) => {
    order = [];
    return new AuthService(
      {} as UsersService,
      {
        findByEmailWithSecrets: vi.fn(() => {
          order.push('findByEmailWithSecrets');
          return Promise.resolve(user);
        }),
        findById: vi.fn().mockResolvedValue(user),
      } as unknown as UsersRepository,
      {
        findCodesByUserId: vi.fn().mockResolvedValue([]),
      } as unknown as PermissionsRepository,
      jwt,
      attempts as unknown as LoginAttemptsRepository,
    );
  };

  it('reserves the attempt BEFORE checking the password, then starts the session and resets the counter', async () => {
    const user = {
      id: 4,
      email: 'a@x.com',
      passwordHash: await hashPassword('Right123'),
      twoFactorEnabled: false,
    };
    const result = await serviceWith(user).login('A@x.com', 'Right123');
    expect(result.token).toEqual(expect.any(String));
    expect(order).toEqual([
      'begin:A@x.com',
      'findByEmailWithSecrets',
      'succeeded:A@x.com',
    ]);
  });

  it('a wrong password stays counted: begin, no release, no reset', async () => {
    const user = {
      id: 4,
      email: 'a@x.com',
      passwordHash: await hashPassword('Right123'),
      twoFactorEnabled: false,
    };
    await expect(
      serviceWith(user).login('a@x.com', 'Wrong123'),
    ).rejects.toThrow('Invalid email or password');
    expect(order).toEqual(['begin:a@x.com', 'findByEmailWithSecrets']);
  });

  it('an unknown email is counted exactly like a real one', async () => {
    await expect(
      serviceWith(undefined).login('nobody@x.com', 'Wrong123'),
    ).rejects.toThrow('Invalid email or password');
    expect(order).toEqual(['begin:nobody@x.com', 'findByEmailWithSecrets']);
  });

  it('a locked email (EM429) is refused before the password is even read', async () => {
    const user = {
      id: 4,
      email: 'a@x.com',
      passwordHash: await hashPassword('Right123'),
      twoFactorEnabled: false,
    };
    await expect(
      serviceWith(user, lockout(true)).login('a@x.com', 'Right123'),
    ).rejects.toBe(LOCKED);
    expect(order).toEqual(['begin:a@x.com']);
  });

  it('right password + 2FA: gives the attempt back (release), does NOT reset the counter', async () => {
    const user = {
      id: 4,
      email: 'a@x.com',
      passwordHash: await hashPassword('Right123'),
      twoFactorEnabled: true,
    };
    await serviceWith(user).login('a@x.com', 'Right123');
    expect(order).toEqual([
      'begin:a@x.com',
      'findByEmailWithSecrets',
      'release:a@x.com',
    ]);
  });

  it('refuses a wrong password with the same message as an unknown email', async () => {
    const user = {
      id: 4,
      email: 'a@x.com',
      passwordHash: await hashPassword('Right123'),
      twoFactorEnabled: false,
    };
    await expect(
      serviceWith(user).login('a@x.com', 'Wrong123'),
    ).rejects.toThrow(new UnauthorizedException('Invalid email or password'));
    await expect(
      serviceWith(undefined).login('nobody@x.com', 'Wrong123'),
    ).rejects.toThrow('Invalid email or password');
  });

  it('answers only a short-lived 2FA token (no session) when 2FA is on', async () => {
    const user = {
      id: 4,
      email: 'a@x.com',
      passwordHash: await hashPassword('Right123'),
      twoFactorEnabled: true,
    };
    const result = await serviceWith(user).login('a@x.com', 'Right123');
    expect(result).toMatchObject({
      token: null,
      user: null,
      requiresTwoFactor: true,
    });
    expect(jwt.decode(result.twoFactorToken!)).toMatchObject({
      sub: 4,
      purpose: '2fa',
    });
  });
});

describe('AuthGuard', () => {
  it('lets a valid session token through and sets userId', async () => {
    const token = await jwt.signAsync({ sub: 4, email: 'a@x.com' });
    const context = contextWith(`Bearer ${token}`);
    await expect(guardFor(new Date(0)).canActivate(context)).resolves.toBe(
      true,
    );
  });

  it('refuses a request without a token: UNAUTHENTICATED', async () => {
    await expect(
      guardFor(new Date(0)).canActivate(contextWith()),
    ).rejects.toThrow('Please log in to continue');
  });

  it('refuses a 2FA-purpose token: it proves the password only, not the code', async () => {
    const token = await jwt.signAsync({ sub: 4, purpose: '2fa' });
    await expect(
      guardFor(new Date(0)).canActivate(contextWith(`Bearer ${token}`)),
    ).rejects.toThrow('Please finish two-factor authentication');
  });

  it('refuses a token created before the last password change', async () => {
    const issuedAt = Math.floor(Date.now() / 1000) - 3600;
    const token = await jwt.signAsync({ sub: 4, iat: issuedAt });
    await expect(
      guardFor(new Date()).canActivate(contextWith(`Bearer ${token}`)),
    ).rejects.toThrow('Your password was changed. Please log in again');
  });

  it('refuses the token of a deleted account', async () => {
    const token = await jwt.signAsync({ sub: 4 });
    await expect(
      guardFor(undefined).canActivate(contextWith(`Bearer ${token}`)),
    ).rejects.toThrow('Your account no longer exists');
  });

  it('refuses a forged token', async () => {
    const forged = await new JwtService({ secret: 'other' }).signAsync({
      sub: 1,
    });
    await expect(
      guardFor(new Date(0)).canActivate(contextWith(`Bearer ${forged}`)),
    ).rejects.toThrow('Your session has expired, please log in again');
  });
});
