import { defineConfig } from 'vitest/config';

/**
 * End-to-end tests (test/*.e2e-spec.ts): the real Nest app on the TEST
 * database, created from scratch by scripts/setup-test-db.mjs (npm run
 * test:e2e runs it first). The other DB_* values come from api-nest/.env (or
 * the environment in CI); only the database name is forced here, so the real
 * data is never touched.
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    // one database for every file: run them one after the other
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    env: {
      DB_NAME: process.env.TEST_DB_NAME ?? 'event_management_system_test',
      NODE_ENV: 'test',
      // face.e2e-spec.ts starts a small stand-in of the Python face service here
      FACE_SERVICE_URL: 'http://127.0.0.1:8765',
      FACE_SERVICE_KEY: 'e2e-face-key',
    },
  },
});
