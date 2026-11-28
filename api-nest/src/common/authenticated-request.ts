import { Request } from 'express';

/**
 * An Express request after AuthGuard checked its JWT.
 * AuthGuard sets `userId`; PermissionsGuard caches the user's permission codes
 * on it, so they are read from the database once per request.
 */
export interface AuthenticatedRequest extends Request {
  userId: number;
  permissions?: Set<string>;
}
