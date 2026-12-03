import { Request } from 'express';

/**
 * An Express request after AuthGuard checked its JWT.
 * AuthGuard sets `userId`; PermissionsGuard caches the user's permission codes
 * on it, so they are read from the database once per request (AuthGuard does
 * the same with its token check in `authCheck`).
 */
export interface AuthenticatedRequest extends Request {
  userId: number;
  permissions?: Set<string>;
  /** AuthGuard's check of the token, done once per request and reused. */
  authCheck?: Promise<{ userId: number } | { error: unknown }>;
}
