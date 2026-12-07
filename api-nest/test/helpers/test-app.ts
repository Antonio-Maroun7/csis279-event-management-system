import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { GqlThrottlerGuard } from '../../src/common/gql-throttler.guard.js';
import { configureApp } from '../../src/setup.js';

/** Password of every fixture account (scripts/setup-test-db.mjs). */
export const PASSWORD = 'Test12345';

/** The fixture accounts. */
export const USERS = {
  admin: 'admin.e2e@test.local',
  organizer: 'organizer.e2e@test.local',
  organizer2: 'organizer2.e2e@test.local',
  attendee1: 'attendee1.e2e@test.local',
  attendee2: 'attendee2.e2e@test.local',
  attendee3: 'attendee3.e2e@test.local',
  attendee4: 'attendee4.e2e@test.local',
} as const;

/** What a GraphQL call answered: data, or the first error's message and code. */
export interface GqlResult<T = Record<string, any>> {
  data: T | null;
  error: { message: string; code: string } | null;
}

/** A running copy of the API on the test database. */
export interface TestApp {
  app: INestApplication;
  /** e.g. "http://127.0.0.1:51234" (for the WebSocket tests) */
  url: string;
  /**
   * Sends one GraphQL operation with supertest.
   * @param query the operation
   * @param variables its variables
   * @param token a session token (none: a visitor)
   */
  gql: <T = Record<string, any>>(
    query: string,
    variables?: Record<string, unknown>,
    token?: string,
  ) => Promise<GqlResult<T>>;
  /**
   * A session token of a fixture account, signed like login does (the login
   * mutation is rate limited, so only the auth tests use it).
   * @param email the account
   */
  tokenFor: (email: string) => Promise<string>;
  /**
   * Runs SQL on the test database.
   * @param sql the query
   * @param replacements its :parameters
   */
  sql: <T = Record<string, any>>(
    sql: string,
    replacements?: Record<string, unknown>,
  ) => Promise<T[]>;
  close: () => Promise<void>;
}

/**
 * Boots the real application (AppModule + configureApp, like main.ts) on the
 * test database, listening on a free port.
 * @param options throttle: false turns the per-IP rate limit (GqlThrottlerGuard)
 *   off, so a test can make many sign-in attempts and see the per-email
 *   lockout alone; default true (the real behavior)
 * @returns the helpers of the test
 */
export const startTestApp = async (
  options: { throttle?: boolean } = {},
): Promise<TestApp> => {
  const builder = Test.createTestingModule({ imports: [AppModule] });
  if (options.throttle === false) {
    builder
      .overrideGuard(GqlThrottlerGuard)
      .useValue({ canActivate: () => true });
  }
  const moduleRef = await builder.compile();
  const app = configureApp(moduleRef.createNestApplication({ logger: false }));
  await app.listen(0, '127.0.0.1');
  const url = (await app.getUrl()).replace('[::1]', '127.0.0.1');
  const sequelize = app.get(Sequelize);
  const jwt = app.get(JwtService);

  const sql: TestApp['sql'] = (query, replacements = {}) =>
    sequelize.query(query, { replacements, type: QueryTypes.SELECT }) as never;

  return {
    app,
    url,
    sql,
    gql: async (query, variables = {}, token) => {
      const req = request(app.getHttpServer())
        .post('/api/graphql')
        .set('Content-Type', 'application/json');
      if (token) req.set('Authorization', `Bearer ${token}`);
      const res = await req.send({ query, variables });
      const body = res.body as {
        data?: unknown;
        errors?: { message: string; extensions?: { code?: string } }[];
      };
      const first = body.errors?.[0];
      return {
        data: (body.data ?? null) as never,
        error: first
          ? { message: first.message, code: first.extensions?.code ?? '' }
          : null,
      };
    },
    tokenFor: async (email) => {
      const [user] = await sql<{ id: number }>(
        'SELECT id FROM public.users WHERE email = :email',
        { email },
      );
      return jwt.signAsync({ sub: user.id, email });
    },
    close: () => app.close(),
  };
};

/**
 * ISO date N days from now at a given UTC hour (events must start in the future).
 * @param days days from now
 * @param hour the UTC hour
 * @returns the ISO string
 */
export const inDays = (days: number, hour = 10): string => {
  const date = new Date(Date.now() + days * 86_400_000);
  date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString();
};

/**
 * @param name a fixture venue or category name
 * @param table "venues" or "categories"
 * @param test the test app
 * @returns its id
 */
export const idOf = async (
  test: TestApp,
  table: 'venues' | 'categories',
  name: string,
): Promise<number> => {
  const [row] = await test.sql<{ id: number }>(
    `SELECT id FROM public.${table} WHERE name = :name`,
    { name },
  );
  return row.id;
};
