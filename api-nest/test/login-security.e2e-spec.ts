import { ConfigService } from '@nestjs/config';
import http from 'node:http';
import request from 'supertest';
import { encryptSecret } from '../src/two-factor/secret-cipher.js';
import { generateCode, generateSecret } from '../src/two-factor/totp.js';
import { startTestApp, TestApp } from './helpers/test-app.js';

const LOGIN = `mutation($i: LoginInput!) { login(input: $i) { token requiresTwoFactor twoFactorToken user { email } } }`;
const VERIFY_2FA = `mutation($i: VerifyTwoFactorLoginInput!) { verifyTwoFactorLogin(input: $i) { token } }`;
const CHALLENGE = `mutation { faceLoginChallenge { challengeToken direction expiresInSeconds } }`;
const FACE_LOGIN = `mutation($i: FaceLoginInput!) { loginWithFace(input: $i) { token requiresTwoFactor twoFactorToken user { email } } }`;
const SET_FACE_LOGIN = `mutation($i: SetFaceLoginInput!) { setFaceLogin(input: $i) { faceLoginEnabled faceLoginEnabledAt } }`;

const PASSWORD = 'Right12345';
const LOCKED =
  /^Too many failed sign-in attempts\. Please try again in \d+ minutes?\.$/;
const FACE_FAILED = 'Face sign-in failed. Try again or use your password.';
/** The challenge and the head turn don't depend on the account: precise messages. */
const FACE_TURN_NOT_SEEN =
  'We could not see your head turn. Look straight at the camera for photo 1, then turn your head clearly to the side shown for photo 2.';
const FACE_CHALLENGE_EXPIRED =
  'The face sign-in took too long. Please start again.';

/**
 * A unit vector of 512 numbers, mostly along `axis`, tilted by `tilt` radians
 * towards axis 511: the cosine distance to unit(axis) is 1 - cos(tilt).
 * @param axis the main direction
 * @param tilt the angle
 * @returns the vector, length 1
 */
const unit = (axis: number, tilt = 0): number[] => {
  const v = Array.from({ length: 512 }, () => 0);
  v[axis] = Math.cos(tilt);
  v[511] += Math.sin(tilt);
  return v;
};
/** pgvector's text form of a vector */
const vec = (v: number[]) => `[${v.join(',')}]`;

let counter = 0;
/**
 * @param label part of the address
 * @returns a new email nobody used yet (the test database lives for the whole run)
 */
const freshEmail = (label: string) =>
  `${label}.${Date.now()}.${++counter}@lockout.test`;

/**
 * Registers a new account (the throttler is off in these tests).
 * @param test the test app
 * @param email its email
 * @returns its id
 */
const register = async (test: TestApp, email: string): Promise<number> => {
  const res = await test.gql<{ register: { user: { id: number } } }>(
    `mutation($i: RegisterInput!) { register(input: $i) { user { id } } }`,
    { i: { email, firstName: 'Lock', lastName: 'Test', password: PASSWORD } },
  );
  expect(res.error).toBeNull();
  return res.data!.register.user.id;
};

/**
 * @param test the test app
 * @param email the email
 * @param password the password
 * @returns the GraphQL answer of login
 */
const login = (test: TestApp, email: string, password: string) =>
  test.gql<{
    login: { token: string | null; twoFactorToken: string | null };
  }>(LOGIN, { i: { email, password } });

/**
 * @param test the test app
 * @param email the email
 * @returns the login_attempts row of that email (or undefined)
 */
const attemptsRow = async (test: TestApp, email: string) =>
  (
    await test.sql<{ failed_count: number; locked: boolean }>(
      `SELECT failed_count, locked_until > NOW() AS locked
         FROM public.login_attempts WHERE email_hash = public.login_email_hash(:email)`,
      { email },
    )
  )[0];

/**
 * Turns 2FA on for an account directly in the database.
 * @param test the test app
 * @param userId the account
 * @returns the base32 secret, to compute codes
 */
const enableTwoFactor = async (test: TestApp, userId: number) => {
  const secret = generateSecret();
  const key = test.app
    .get(ConfigService)
    .getOrThrow<string>('TWO_FACTOR_ENCRYPTION_KEY');
  await test.sql(
    `UPDATE public.users SET two_factor_secret = :secret, two_factor_enabled = true
      WHERE id = :id RETURNING id`,
    { secret: encryptSecret(secret, key), id: userId },
  );
  return secret;
};

describe('per-email sign-in lockout (migration 016)', () => {
  let test: TestApp;
  beforeAll(async () => {
    // the per-IP throttler off: this file tests the per-email lockout alone
    test = await startTestApp({ throttle: false });
  });
  afterAll(() => test.close());

  it('5 wrong passwords, then the 6th is refused even with the RIGHT password (TOO_MANY_REQUESTS)', async () => {
    const email = freshEmail('five');
    await register(test, email);
    for (let i = 0; i < 5; i++) {
      expect((await login(test, email, 'Wrong12345')).error).toEqual({
        code: 'UNAUTHENTICATED',
        message: 'Invalid email or password',
      });
    }
    const locked = await login(test, email, PASSWORD);
    expect(locked.error?.code).toBe('TOO_MANY_REQUESTS');
    expect(locked.error?.message).toMatch(LOCKED);
    expect(locked.data).toBeNull();
    expect(await attemptsRow(test, email)).toEqual({
      failed_count: 5,
      locked: true,
    });
  });

  it('an unknown email is locked exactly the same way (no enumeration), whatever the letter case', async () => {
    const email = freshEmail('nobody');
    const answers: (string | undefined)[] = [];
    for (let i = 0; i < 5; i++) {
      answers.push((await login(test, email, 'Wrong12345')).error?.message);
    }
    expect(new Set(answers)).toEqual(new Set(['Invalid email or password']));
    const locked = await login(test, `  ${email.toUpperCase()} `, 'Wrong12345');
    expect(locked.error?.code).toBe('TOO_MANY_REQUESTS');
    expect(locked.error?.message).toMatch(LOCKED);
  });

  it('when the lock expires, the right password works and the counter is forgotten', async () => {
    const email = freshEmail('expiry');
    await register(test, email);
    for (let i = 0; i < 5; i++) await login(test, email, 'Wrong12345');
    expect((await login(test, email, PASSWORD)).error?.code).toBe(
      'TOO_MANY_REQUESTS',
    );
    // jump past the 15 minutes
    await test.sql(
      `UPDATE public.login_attempts SET locked_until = NOW() - interval '1 second'
        WHERE email_hash = public.login_email_hash(:email) RETURNING failed_count`,
      { email },
    );
    const ok = await login(test, email, PASSWORD);
    expect(ok.error).toBeNull();
    expect(ok.data!.login.token).toEqual(expect.any(String));
    expect(await attemptsRow(test, email)).toBeUndefined();
  });

  it('a full sign-in resets the count: 4 wrong + 1 right + 4 wrong is NOT locked', async () => {
    const email = freshEmail('reset');
    await register(test, email);
    for (let i = 0; i < 4; i++) await login(test, email, 'Wrong12345');
    expect((await login(test, email, PASSWORD)).error).toBeNull();
    for (let i = 0; i < 4; i++) {
      expect((await login(test, email, 'Wrong12345')).error?.code).toBe(
        'UNAUTHENTICATED',
      );
    }
    expect((await login(test, email, PASSWORD)).error).toBeNull();
  });

  it('other IPs (X-Forwarded-For) and other browsers (User-Agent) are still locked: the key is the email', async () => {
    const email = freshEmail('proxy');
    await register(test, email);
    for (let i = 0; i < 5; i++) {
      await request(test.app.getHttpServer())
        .post('/api/graphql')
        .set('X-Forwarded-For', `10.0.0.${i + 1}`)
        .set('User-Agent', `agent-${i}`)
        .send({
          query: LOGIN,
          variables: { i: { email, password: 'Wrong12345' } },
        });
    }
    const res = await request(test.app.getHttpServer())
      .post('/api/graphql')
      .set('X-Forwarded-For', '203.0.113.9')
      .set('User-Agent', 'another-browser')
      .send({ query: LOGIN, variables: { i: { email, password: PASSWORD } } });
    expect(res.body.errors[0].extensions.code).toBe('TOO_MANY_REQUESTS');
    expect(res.body.errors[0].message).toMatch(LOCKED);
  });

  it('race: 10 parallel wrong logins → exactly 5 password checks, the others TOO_MANY_REQUESTS, row consistent', async () => {
    const email = freshEmail('race');
    await register(test, email);
    const answers = await Promise.all(
      Array.from({ length: 10 }, () => login(test, email, 'Wrong12345')),
    );
    const codes = answers.map((a) => a.error?.code);
    expect(codes.filter((c) => c === 'UNAUTHENTICATED')).toHaveLength(5);
    expect(codes.filter((c) => c === 'TOO_MANY_REQUESTS')).toHaveLength(5);
    expect(await attemptsRow(test, email)).toEqual({
      failed_count: 5,
      locked: true,
    });
  });

  it('2FA: a right password with the code still pending does NOT reset the count; wrong codes are counted', async () => {
    const email = freshEmail('twofa');
    const userId = await register(test, email);
    const secret = await enableTwoFactor(test, userId);
    for (let i = 0; i < 3; i++) await login(test, email, 'Wrong12345');

    const step = await login(test, email, PASSWORD);
    expect(step.data!.login.twoFactorToken).toEqual(expect.any(String));
    // the password step was given back, not forgotten: still 3
    expect((await attemptsRow(test, email))!.failed_count).toBe(3);

    const twoFactorToken = step.data!.login.twoFactorToken!;
    const now = [-30_000, 0, 30_000].map((ms) =>
      generateCode(secret, Date.now() + ms),
    );
    const wrong = ['111111', '222222', '333333'].find((c) => !now.includes(c))!;
    for (let i = 0; i < 2; i++) {
      expect(
        (await test.gql(VERIFY_2FA, { i: { twoFactorToken, code: wrong } }))
          .error?.code,
      ).toBe('UNAUTHENTICATED');
    }
    // 3 passwords + 2 codes = 5: even the right code is refused now
    const locked = await test.gql(VERIFY_2FA, {
      i: { twoFactorToken, code: generateCode(secret) },
    });
    expect(locked.error?.code).toBe('TOO_MANY_REQUESTS');
  });

  it('2FA: the right code completes the sign-in and resets the count', async () => {
    const email = freshEmail('twofa-ok');
    const userId = await register(test, email);
    const secret = await enableTwoFactor(test, userId);
    await login(test, email, 'Wrong12345');
    const step = await login(test, email, PASSWORD);
    const done = await test.gql<{ verifyTwoFactorLogin: { token: string } }>(
      VERIFY_2FA,
      {
        i: {
          twoFactorToken: step.data!.login.twoFactorToken,
          code: generateCode(secret),
        },
      },
    );
    expect(done.data!.verifyTwoFactorLogin.token).toEqual(expect.any(String));
    expect(await attemptsRow(test, email)).toBeUndefined();
  });

  it('login_attempts_cleanup forgets idle rows but keeps active locks', async () => {
    const idle = freshEmail('idle');
    const locked = freshEmail('locked');
    await login(test, idle, 'Wrong12345');
    for (let i = 0; i < 5; i++) await login(test, locked, 'Wrong12345');
    await test.sql(
      `UPDATE public.login_attempts SET updated_at = NOW() - interval '2 days'
        WHERE email_hash IN (public.login_email_hash(:idle), public.login_email_hash(:locked))
        RETURNING failed_count`,
      { idle, locked },
    );
    await test.sql('SELECT public.login_attempts_cleanup()');
    expect(await attemptsRow(test, idle)).toBeUndefined();
    expect((await attemptsRow(test, locked))!.locked).toBe(true);
  });
});

describe('the per-IP throttler stays a second layer and ignores X-Forwarded-For', () => {
  let test: TestApp;
  beforeAll(async () => {
    test = await startTestApp();
  });
  afterAll(() => test.close());

  it('a 6th login from the same socket is throttled even with a new X-Forwarded-For each time', async () => {
    const codes: string[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await request(test.app.getHttpServer())
        .post('/api/graphql')
        .set('X-Forwarded-For', `198.51.100.${i + 1}`)
        .send({
          query: LOGIN,
          variables: { i: { email: freshEmail('ip'), password: 'Wrong12345' } },
        });
      codes.push(res.body.errors[0].extensions.code);
    }
    expect(codes.slice(0, 5)).toEqual(Array(5).fill('UNAUTHENTICATED'));
    expect(codes[5]).toBe('TOO_MANY_REQUESTS');
  });
});

describe('sign in with face (migration 016, stand-in face service)', () => {
  let test: TestApp;
  let stub: http.Server;
  /** What the stand-in face service sees in each photo (the photo text is the key). */
  const photos: Record<string, { embedding: number[]; yaw: number }> = {};

  beforeAll(async () => {
    test = await startTestApp({ throttle: false });
    stub = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        const photo = photos[(JSON.parse(body) as { image: string }).image];
        const answer =
          req.headers['x-face-service-key'] !== 'e2e-face-key'
            ? { status: 401, body: { detail: 'Invalid face service key' } }
            : photo
              ? {
                  status: 200,
                  body: { ...photo, faces: 1, probability: 0.99 },
                }
              : { status: 422, body: { detail: 'No face found in the photo' } };
        res.writeHead(answer.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(answer.body));
      });
    });
    await new Promise<void>((resolve) =>
      stub.listen(8765, '127.0.0.1', resolve),
    );
  });
  afterAll(async () => {
    await new Promise((resolve) => stub.close(resolve));
    await test.close();
  });

  /**
   * A new account with an enrolled face along `axis` (face sign-in still off),
   * and its photos: frontal, turned left, turned right, someone else.
   * @param axis the "identity" of the face
   * @returns the email, id, a session token and the photo names
   */
  const person = async (axis: number) => {
    const email = freshEmail(`face${axis}`);
    const id = await register(test, email);
    await test.sql(
      `INSERT INTO public.face_profiles (user_id, embedding, consented_at)
       VALUES (:id, CAST(:embedding AS vector), NOW()) RETURNING user_id`,
      { id, embedding: vec(unit(axis)) },
    );
    const name = `P${axis}x`;
    photos[`${name}FRONT`] = { embedding: unit(axis, 0.2), yaw: 0.02 };
    photos[`${name}LEFT`] = { embedding: unit(axis, 0.5), yaw: 0.33 };
    photos[`${name}RIGHT`] = { embedding: unit(axis, 0.5), yaw: -0.31 };
    return {
      email,
      id,
      token: await test.tokenFor(email),
      front: `${name}FRONT`,
      turned: (direction: string) => `${name}${direction}`,
    };
  };

  /**
   * Turns face sign-in on with the password.
   * @param token the session of the account
   */
  const enable = async (token: string) => {
    const res = await test.gql(
      SET_FACE_LOGIN,
      { i: { enabled: true, password: PASSWORD } },
      token,
    );
    expect(res.error).toBeNull();
  };

  /**
   * Asks a challenge, then signs in with the given photos.
   * @param email the typed email
   * @param front the photo 1
   * @param turned photo 2 for the direction the challenge asked
   * @returns the GraphQL answer and the challenge
   */
  const faceLogin = async (
    email: string,
    front: string,
    turned: (direction: string) => string,
  ) => {
    const challenge = (
      await test.gql<{
        faceLoginChallenge: { challengeToken: string; direction: string };
      }>(CHALLENGE)
    ).data!.faceLoginChallenge;
    const res = await test.gql<{
      loginWithFace: {
        token: string | null;
        requiresTwoFactor: boolean;
        user: { email: string } | null;
      };
    }>(FACE_LOGIN, {
      i: {
        email,
        challengeToken: challenge.challengeToken,
        frontImage: front,
        turnedImage: turned(challenge.direction),
      },
    });
    return { res, challenge };
  };

  it('verify_face_login (SQL): only the typed account, only when on, only within 0.30', async () => {
    const a = await person(40);
    const check = async (email: string, embedding: number[]) =>
      (
        await test.sql<{ id: number | null }>(
          `SELECT public.verify_face_login(:email, CAST(:embedding AS vector)) AS id`,
          { email, embedding: vec(embedding) },
        )
      )[0].id;
    // off by default
    expect(await check(a.email, unit(40))).toBeNull();
    await enable(a.token);
    expect(await check(a.email, unit(40, 0.2))).toBe(a.id);
    expect(await check(a.email.toUpperCase(), unit(40, 0.2))).toBe(a.id);
    // distance 1 - cos(0.8) ≈ 0.303 > 0.30
    expect(await check(a.email, unit(40, 0.8))).toBeNull();
    // another person, or the right face with another email
    expect(await check(a.email, unit(41))).toBeNull();
    expect(await check(freshEmail('other'), unit(40))).toBeNull();
    // a new face (re-enrollment) turns face sign-in off again
    await test.sql(
      `UPDATE public.face_profiles SET embedding = CAST(:embedding AS vector)
        WHERE user_id = :id RETURNING user_id`,
      { id: a.id, embedding: vec(unit(40, 0.1)) },
    );
    expect(await check(a.email, unit(40, 0.1))).toBeNull();
  });

  it('setFaceLogin: the password is needed to turn it on (and checked), not to turn it off', async () => {
    const a = await person(50);
    expect(
      (await test.gql(SET_FACE_LOGIN, { i: { enabled: true } }, a.token)).error,
    ).toEqual({
      code: 'BAD_REQUEST',
      message: 'Your password is required to turn on sign in with face',
    });
    expect(
      (
        await test.gql(
          SET_FACE_LOGIN,
          { i: { enabled: true, password: 'Wrong12345' } },
          a.token,
        )
      ).error,
    ).toEqual({ code: 'BAD_REQUEST', message: 'Your password is not correct' });
    const on = await test.gql<{
      setFaceLogin: { faceLoginEnabled: boolean; faceLoginEnabledAt: string };
    }>(SET_FACE_LOGIN, { i: { enabled: true, password: PASSWORD } }, a.token);
    expect(on.data!.setFaceLogin.faceLoginEnabled).toBe(true);
    expect(on.data!.setFaceLogin.faceLoginEnabledAt).toEqual(
      expect.any(String),
    );
    const off = await test.gql<{ setFaceLogin: { faceLoginEnabled: boolean } }>(
      SET_FACE_LOGIN,
      { i: { enabled: false } },
      a.token,
    );
    expect(off.data!.setFaceLogin.faceLoginEnabled).toBe(false);
  });

  it('signs in with face: the same answer as login, and the challenge works only once', async () => {
    const a = await person(60);
    await enable(a.token);
    const { res, challenge } = await faceLogin(a.email, a.front, a.turned);
    expect(res.error).toBeNull();
    expect(res.data!.loginWithFace).toMatchObject({
      token: expect.any(String),
      requiresTwoFactor: false,
      user: { email: a.email },
    });
    expect(challenge.direction).toMatch(/^(LEFT|RIGHT)$/);

    const reused = await test.gql(FACE_LOGIN, {
      i: {
        email: a.email,
        challengeToken: challenge.challengeToken,
        frontImage: a.front,
        turnedImage: a.turned(challenge.direction),
      },
    });
    expect(reused.error).toEqual({
      code: 'UNAUTHENTICATED',
      message: FACE_CHALLENGE_EXPIRED,
    });
  });

  it('every account-related failure gives the same generic message', async () => {
    const a = await person(70);
    const b = await person(71);
    await enable(a.token);
    // b enrolled but never turned face sign-in on
    const failures = [
      await faceLogin(b.email, b.front, b.turned),
      await faceLogin(freshEmail('ghost'), a.front, a.turned),
      await faceLogin(a.email, b.front, b.turned),
    ];
    for (const { res } of failures) {
      expect(res.error).toEqual({
        code: 'UNAUTHENTICATED',
        message: FACE_FAILED,
      });
    }
  });

  it('a head turn that was not seen says so (it never depends on the account)', async () => {
    const a = await person(72);
    await enable(a.token);
    const notTurned = [
      // the head turned the wrong way
      await faceLogin(a.email, a.front, (d) =>
        a.turned(d === 'LEFT' ? 'RIGHT' : 'LEFT'),
      ),
      // the same frontal photo twice (a printed photo can't turn)
      await faceLogin(a.email, a.front, () => a.front),
      // the same answer for an email that doesn't exist: nothing is revealed
      await faceLogin(freshEmail('ghost2'), a.front, () => a.front),
    ];
    for (const { res } of notTurned) {
      expect(res.error).toEqual({
        code: 'UNAUTHENTICATED',
        message: FACE_TURN_NOT_SEEN,
      });
    }
  });

  it('a photo problem is shown as it is (BAD_REQUEST), and a bad email is refused by validation', async () => {
    const a = await person(80);
    await enable(a.token);
    const { res } = await faceLogin(a.email, 'NOFACE', a.turned);
    expect(res.error).toEqual({
      code: 'BAD_REQUEST',
      message: 'No face found in the photo',
    });
    const badEmail = await faceLogin('not-an-email', a.front, a.turned);
    expect(badEmail.res.error?.code).toBe('BAD_REQUEST');
  });

  it('2FA still applies: the face only replaces the password step', async () => {
    const a = await person(90);
    await enable(a.token);
    await enableTwoFactor(test, a.id);
    const { res } = await faceLogin(a.email, a.front, a.turned);
    expect(res.data!.loginWithFace).toMatchObject({
      token: null,
      requiresTwoFactor: true,
      user: null,
    });
  });

  it('face attempts share the per-email lockout, and are race-safe too', async () => {
    const a = await person(100);
    const b = await person(101);
    await enable(a.token);
    const answers = await Promise.all(
      Array.from({ length: 10 }, () => faceLogin(a.email, b.front, b.turned)),
    );
    const codes = answers.map(({ res }) => res.error?.code);
    expect(codes.filter((c) => c === 'UNAUTHENTICATED')).toHaveLength(5);
    expect(codes.filter((c) => c === 'TOO_MANY_REQUESTS')).toHaveLength(5);
    expect(await attemptsRow(test, a.email)).toEqual({
      failed_count: 5,
      locked: true,
    });
    // now even the right face, and the right password, are refused
    expect((await faceLogin(a.email, a.front, a.turned)).res.error?.code).toBe(
      'TOO_MANY_REQUESTS',
    );
    expect((await login(test, a.email, PASSWORD)).error?.code).toBe(
      'TOO_MANY_REQUESTS',
    );
  });
});
