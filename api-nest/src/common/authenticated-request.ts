import { Request } from 'express';

/**
 * An Express request after AuthGuard checked its JWT.
 * AuthGuard sets `userId`; RolesGuard (step 3) sets `role` from the database.
 */
export interface AuthenticatedRequest extends Request {
  userId: number;
  role?: 'attendee' | 'organizer' | 'admin';
}
