import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * TOTP (RFC 6238): the 6-digit code that changes every 30 seconds in
 * Google Authenticator, Microsoft Authenticator, Authy...
 *
 * code = last 6 digits of HMAC-SHA1(secret, number of 30-second steps since 1970)
 *
 * Written with Node's crypto module only (no extra package). It gives the same
 * codes as the midterm's speakeasy library, so secrets saved by the old API still work.
 */

/** RFC 4648 base32 alphabet: authenticator apps expect the secret in this format. */
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;
const DIGITS = 6;

/**
 * @param bytes raw bytes
 * @returns the bytes as base32 text, e.g. "JBSWY3DPEHPK3PXP"
 */
export function base32Encode(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32[(value << (5 - bits)) & 31];
  return output;
}

/**
 * @param text base32 text; spaces, "=" padding and lower case are accepted
 * @returns the raw bytes
 * @throws Error when the text has a character that is not base32
 */
export function base32Decode(text: string): Buffer {
  const clean = text.replace(/[\s=]/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index === -1) throw new Error('Invalid base32 secret');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/**
 * @returns a new random secret (20 bytes = 160 bits, as RFC 4226 recommends), in base32
 */
export function generateSecret(): string {
  return base32Encode(randomBytes(20));
}

/**
 * @param secret the base32 secret
 * @param timeMs the moment to compute the code for (default: now)
 * @returns the 6-digit code, e.g. "081804"
 */
export function generateCode(
  secret: string,
  timeMs: number = Date.now(),
): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(timeMs / 1000 / STEP_SECONDS)));

  const hmac = createHmac('sha1', base32Decode(secret))
    .update(counter)
    .digest();
  // "dynamic truncation": the last 4 bits choose where to read 4 bytes
  const offset = hmac[hmac.length - 1] & 0x0f;
  const number = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
  return number.toString().padStart(DIGITS, '0');
}

/**
 * Accepts the current code and the ones 30 seconds before and after,
 * so a small clock difference between the phone and the server doesn't matter.
 *
 * @param secret the base32 secret
 * @param code the 6 digits typed by the user
 * @param timeMs the moment to check against (default: now)
 * @returns true when the code is valid
 */
export function verifyCode(
  secret: string,
  code: string,
  timeMs: number = Date.now(),
): boolean {
  const typed = Buffer.from(code);
  return [-1, 0, 1].some((step) => {
    const expected = Buffer.from(
      generateCode(secret, timeMs + step * STEP_SECONDS * 1000),
    );
    // compares in constant time, so the answer time gives no hint about the code
    return expected.length === typed.length && timingSafeEqual(expected, typed);
  });
}

/**
 * The text inside the QR code. Scanning it adds the account to the authenticator app.
 *
 * @param secret the base32 secret
 * @param account shown in the app under the issuer, e.g. the user's email
 * @param issuer shown in the app as the service name
 * @returns an "otpauth://totp/..." URL
 */
export function otpauthUrl(
  secret: string,
  account: string,
  issuer = 'EventFlow',
): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}
