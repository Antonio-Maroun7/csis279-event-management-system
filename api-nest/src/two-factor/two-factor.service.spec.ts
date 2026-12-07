import { ConfigService } from '@nestjs/config';
import { AuthService } from '../auth/auth.service.js';
import { LoginAttemptsRepository } from '../auth/login-attempts.repository.js';
import { UsersRepository } from '../users/users.repository.js';
import { encryptSecret } from './secret-cipher.js';
import { generateCode, generateSecret } from './totp.js';
import { TwoFactorRepository } from './two-factor.repository.js';
import { TwoFactorService } from './two-factor.service.js';

const KEY = 'unit-test-two-factor-key-0123456789';
const SECRET = generateSecret();

/**
 * @returns a 6-digit code that is NOT valid now (none of the 3 accepted windows)
 */
const wrongCode = (): string => {
  const valid = [-30_000, 0, 30_000].map((ms) =>
    generateCode(SECRET, Date.now() + ms),
  );
  for (let n = 0; ; n++) {
    const code = String(n).padStart(6, '0');
    if (!valid.includes(code)) return code;
  }
};

/**
 * The service with every dependency mocked, and a log of the lockout calls.
 * @returns the service, the call order and the mocks
 */
const setup = () => {
  const order: string[] = [];
  const user = {
    id: 4,
    email: 'a@x.com',
    twoFactorSecret: encryptSecret(SECRET, KEY),
    twoFactorEnabled: true,
  };
  const loginAttempts = {
    begin: vi.fn((email: string) => {
      order.push(`begin:${email}`);
      return Promise.resolve(1);
    }),
    release: vi.fn(),
    succeeded: vi.fn((email: string) => {
      order.push(`succeeded:${email}`);
      return Promise.resolve();
    }),
  };
  const authService = {
    verifyTwoFactorToken: vi.fn().mockResolvedValue(4),
    createSession: vi.fn(() => {
      order.push('createSession');
      return Promise.resolve({ token: 'session', requiresTwoFactor: false });
    }),
  };
  const service = new TwoFactorService(
    {
      findUser: vi.fn().mockResolvedValue(user),
      useBackupCode: vi.fn().mockResolvedValue(false),
    } as unknown as TwoFactorRepository,
    {
      findById: vi.fn().mockResolvedValue(user),
    } as unknown as UsersRepository,
    authService as unknown as AuthService,
    {
      getOrThrow: () => KEY,
    } as unknown as ConfigService,
    loginAttempts as unknown as LoginAttemptsRepository,
  );
  return { service, order, loginAttempts, authService };
};

describe('TwoFactorService.verifyLogin (2FA codes count in the lockout)', () => {
  it('a wrong code is counted (begin) and never resets the counter', async () => {
    const { service, order, loginAttempts } = setup();
    await expect(service.verifyLogin('2fa-token', wrongCode())).rejects.toThrow(
      'Invalid verification code',
    );
    expect(order).toEqual(['begin:a@x.com']);
    expect(loginAttempts.release).not.toHaveBeenCalled();
  });

  it('a wrong backup code is counted too', async () => {
    const { service, order } = setup();
    await expect(service.verifyLogin('2fa-token', 'ABCD-EFGH')).rejects.toThrow(
      'Invalid verification code',
    );
    expect(order).toEqual(['begin:a@x.com']);
  });

  it('the right code: begin, then succeeded (counter reset), then the session', async () => {
    const { service, order } = setup();
    await expect(
      service.verifyLogin('2fa-token', generateCode(SECRET)),
    ).resolves.toMatchObject({ token: 'session' });
    expect(order).toEqual([
      'begin:a@x.com',
      'succeeded:a@x.com',
      'createSession',
    ]);
  });

  it('a locked email (EM429) is refused before the code is checked', async () => {
    const { service, loginAttempts, authService } = setup();
    const locked = new Error('Too many failed sign-in attempts');
    loginAttempts.begin.mockRejectedValueOnce(locked);
    await expect(
      service.verifyLogin('2fa-token', generateCode(SECRET)),
    ).rejects.toBe(locked);
    expect(loginAttempts.succeeded).not.toHaveBeenCalled();
    expect(authService.createSession).not.toHaveBeenCalled();
  });
});
