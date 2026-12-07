import { PASSWORD, startTestApp, TestApp, USERS } from './helpers/test-app.js';

const LOGIN = `mutation($i: LoginInput!) { login(input: $i) { token requiresTwoFactor user { email permissions } } }`;

describe('auth (register, login, me, permissions)', () => {
  let test: TestApp;
  beforeAll(async () => {
    test = await startTestApp();
  });
  afterAll(() => test.close());

  it('register creates an attendee and logs them in; me answers with that user', async () => {
    const email = `new${Date.now()}@test.local`;
    const reg = await test.gql<{
      register: {
        token: string;
        user: { email: string; permissions: string[] };
      };
    }>(
      `mutation($i: RegisterInput!) { register(input: $i) { token user { email permissions } } }`,
      {
        i: {
          firstName: 'New',
          lastName: 'User',
          email,
          password: 'Newuser123',
        },
      },
    );
    expect(reg.error).toBeNull();
    // the database gave the default role (attendee) through a trigger
    expect(reg.data!.register.user.permissions).toContain(
      'registrations:create',
    );
    expect(reg.data!.register.user.permissions).not.toContain('events:create');

    const me = await test.gql(`{ me { email } }`, {}, reg.data!.register.token);
    expect(me.data).toEqual({ me: { email } });
  });

  it('register refuses a duplicate email (CONFLICT) and a weak password (BAD_REQUEST)', async () => {
    const dup = await test.gql(
      `mutation($i: RegisterInput!) { register(input: $i) { token } }`,
      {
        i: {
          firstName: 'A',
          lastName: 'B',
          email: USERS.attendee1,
          password: 'Another123',
        },
      },
    );
    expect(dup.error?.code).toBe('CONFLICT');
    const weak = await test.gql(
      `mutation($i: RegisterInput!) { register(input: $i) { token } }`,
      {
        i: {
          firstName: 'A',
          lastName: 'B',
          email: 'weak@test.local',
          password: 'short',
        },
      },
    );
    expect(weak.error?.code).toBe('BAD_REQUEST');
  });

  it('login works with the right password', async () => {
    const res = await test.gql<{
      login: { token: string; user: { email: string } };
    }>(LOGIN, {
      i: { email: USERS.organizer, password: PASSWORD },
    });
    expect(res.error).toBeNull();
    expect(res.data!.login.token).toEqual(expect.any(String));
    expect(res.data!.login.user.email).toBe(USERS.organizer);
  });

  it('login with a wrong password → UNAUTHENTICATED "Invalid email or password"', async () => {
    const res = await test.gql(LOGIN, {
      i: { email: USERS.organizer, password: 'Wrong12345' },
    });
    expect(res.error).toEqual({
      code: 'UNAUTHENTICATED',
      message: 'Invalid email or password',
    });
  });

  it('a private query without a token → UNAUTHENTICATED', async () => {
    const res = await test.gql(`{ me { email } }`);
    expect(res.error?.code).toBe('UNAUTHENTICATED');
  });

  it('an operation without the permission → FORBIDDEN', async () => {
    const attendee = await test.tokenFor(USERS.attendee1);
    const res = await test.gql(`{ users { total } }`, {}, attendee);
    expect(res.error?.code).toBe('FORBIDDEN');
  });

  it('a query nested deeper than 8 levels → BAD_REQUEST before anything runs', async () => {
    const deep =
      '{ event(id: 1) { venue { events { venue { events { venue { events { venue { events { id } } } } } } } } } }';
    const res = await test.gql(deep);
    expect(res.error).toEqual({
      code: 'BAD_REQUEST',
      message: 'This query is too deep (10 levels, at most 8)',
    });
  });
});
