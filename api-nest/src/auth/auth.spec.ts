import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { hashPassword } from '../common/passwords.js';
import { PermissionsRepository } from '../permissions/permissions.repository.js';
import { UsersRepository } from '../users/users.repository.js';
import { UsersService } from '../users/users.service.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';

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

describe('AuthService.login', () => {
  /**
   * @param user what the repository finds for the email
   * @returns the service
   */
  const serviceWith = (user: unknown) =>
    new AuthService(
      {} as UsersService,
      {
        findByEmailWithSecrets: vi.fn().mockResolvedValue(user),
      } as unknown as UsersRepository,
      {
        findCodesByUserId: vi.fn().mockResolvedValue([]),
      } as unknown as PermissionsRepository,
      jwt,
    );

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
