#!/usr/bin/env node
/**
 * Creates the e2e test database from scratch: DROP + CREATE, the schema
 * (database/event_management_system.sql), every migration in order
 * (database/migrations/0*.sql), then a few fixtures.
 *
 *   npm run test:e2e        (runs this first)
 *   node scripts/setup-test-db.mjs
 *
 * Connection: the DB_HOST / DB_PORT / DB_USER / DB_PASSWORD of the
 * environment, else of api-nest/.env. Database name: TEST_DB_NAME
 * (default event_management_system_test). It MUST end with "_test": the
 * script refuses to drop anything else, so it can never touch the real data.
 *
 * Needs psql (the schema file contains psql commands): on PATH, in PSQL_PATH,
 * or in C:\Program Files\PostgreSQL\<version>\bin on Windows.
 *
 * Fixtures (password of every account: Test12345):
 *   admin.e2e@test.local (admin) · organizer.e2e@test.local, organizer2.e2e@test.local
 *   (organizer) · attendee1..4.e2e@test.local (attendee)
 *   category "E2E Category", venues "E2E Hall" (100 seats) and "E2E Tiny Room" (5 seats)
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import pg from 'pg';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const API = path.resolve(import.meta.dirname, '..');

/**
 * Reads api-nest/.env (KEY=value lines), without printing anything.
 * @returns {Record<string, string>} the values, {} when there is no file
 */
const readDotEnv = () => {
  const file = path.join(API, '.env');
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .filter((line) => /^[A-Z_]+=/.test(line))
      .map((line) => {
        const i = line.indexOf('=');
        let value = line.slice(i + 1).trim();
        if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
        return [line.slice(0, i), value];
      }),
  );
};

/**
 * @returns {string} the psql executable to use
 * @throws {Error} when no psql can be found
 */
const findPsql = () => {
  if (process.env.PSQL_PATH) return process.env.PSQL_PATH;
  const probe = spawnSync('psql', ['--version'], { encoding: 'utf8' });
  if (probe.status === 0) return 'psql';
  if (process.platform === 'win32') {
    const base = 'C:\\Program Files\\PostgreSQL';
    const versions = fs.existsSync(base)
      ? fs.readdirSync(base).sort((a, b) => Number(b) - Number(a))
      : [];
    for (const version of versions) {
      const exe = path.join(base, version, 'bin', 'psql.exe');
      if (fs.existsSync(exe)) return exe;
    }
  }
  throw new Error('psql not found: put it on PATH or set PSQL_PATH');
};

const env = { ...readDotEnv(), ...process.env };
const config = {
  host: env.DB_HOST ?? 'localhost',
  port: Number(env.DB_PORT ?? 5432),
  user: env.DB_USER ?? 'postgres',
  password: env.DB_PASSWORD,
};
const database = env.TEST_DB_NAME ?? 'event_management_system_test';

if (!/_test$/.test(database)) {
  console.error(`Refusing to recreate "${database}": a test database name must end with "_test".`);
  process.exit(1);
}

/**
 * Runs one SQL file with psql, stopping at the first error.
 * @param {string} psql the psql executable
 * @param {string} file the .sql file
 * @throws {Error} with psql's output when the file fails
 */
const runSqlFile = (psql, file) => {
  const result = spawnSync(
    psql,
    ['-h', config.host, '-p', String(config.port), '-U', config.user, '-d', database,
      '-v', 'ON_ERROR_STOP=1', '-q', '-f', file],
    { encoding: 'utf8', env: { ...process.env, PGPASSWORD: config.password ?? '' } },
  );
  if (result.status !== 0) {
    throw new Error(`${path.basename(file)} failed:\n${result.stderr || result.stdout}`);
  }
};

/**
 * Drops and recreates the database, loads the schema and the migrations,
 * inserts the fixtures.
 * @returns {Promise<void>}
 */
const main = async () => {
  const psql = findPsql();

  const admin = new pg.Client({ ...config, database: 'postgres' });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${database}`);
  await admin.end();

  runSqlFile(psql, path.join(ROOT, 'database', 'event_management_system.sql'));
  const migrations = fs
    .readdirSync(path.join(ROOT, 'database', 'migrations'))
    .filter((name) => /^\d+_.*\.sql$/.test(name))
    .sort();
  for (const name of migrations) {
    runSqlFile(psql, path.join(ROOT, 'database', 'migrations', name));
  }

  const client = new pg.Client({ ...config, database });
  await client.connect();
  const hash = await bcrypt.hash('Test12345', 10);
  const users = [
    ['E2E', 'Admin', 'admin.e2e@test.local', 'admin'],
    ['Olivia', 'Organizer', 'organizer.e2e@test.local', 'organizer'],
    ['Omar', 'Organizer', 'organizer2.e2e@test.local', 'organizer'],
    ['Sara', 'Haddad', 'attendee1.e2e@test.local', 'attendee'],
    ['Karim', 'Nassar', 'attendee2.e2e@test.local', 'attendee'],
    ['Lea', 'Khoury', 'attendee3.e2e@test.local', 'attendee'],
    ['Rami', 'Saad', 'attendee4.e2e@test.local', 'attendee'],
  ];
  for (const [first, last, email, role] of users) {
    // the role column gives the matching role (trigger trg_users_assign_initial_role)
    await client.query(
      `INSERT INTO public.users (first_name, last_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, $5)`,
      [first, last, email, hash, role],
    );
  }
  await client.query(
    `INSERT INTO public.categories (name, description) VALUES ('E2E Category', 'Fixtures')`,
  );
  await client.query(
    `INSERT INTO public.venues (name, address, city, max_capacity) VALUES
       ('E2E Hall', 'Test street', 'Testville', 100),
       ('E2E Tiny Room', 'Test street', 'Testville', 5)`,
  );
  await client.end();

  console.log(
    `Test database "${database}" ready on ${config.host}:${config.port} (${migrations.length} migrations, ${users.length} fixture users)`,
  );
};

main().catch((error) => {
  console.error(`setup-test-db failed: ${error.message}`);
  process.exit(1);
});
