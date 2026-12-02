/**
 * What the API puts inside its JWTs.
 * - a session token: { sub, email }
 * - a 2FA login token (step 4): { sub, purpose: '2fa' }; it only allows sending the 2FA code
 */
export interface TokenPayload {
  sub: number;
  email?: string;
  purpose?: '2fa';
  iat?: number;
}
