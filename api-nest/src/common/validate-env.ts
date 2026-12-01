/** Settings the API cannot start without. */
const REQUIRED = [
  'DB_HOST',
  'DB_USER',
  'DB_PASSWORD',
  'DB_NAME',
  'JWT_SECRET',
  'TWO_FACTOR_ENCRYPTION_KEY',
] as const;

/**
 * Checks api-nest/.env when the app starts (ConfigModule `validate` option),
 * so a missing value stops the server with a clear message instead of a
 * confusing error at the first request.
 *
 * @param env the variables read from .env and from the environment
 * @returns the same variables, unchanged
 * @throws Error listing every missing variable
 */
export function validateEnv(
  env: Record<string, unknown>,
): Record<string, unknown> {
  const missing = REQUIRED.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing in api-nest/.env: ${missing.join(', ')} (copy .env.example to .env)`,
    );
  }
  return env;
}
