import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

/**
 * Encrypts the TOTP secret before it is saved in users.two_factor_secret,
 * so a copy of the database alone can't generate anybody's codes.
 *
 * AES-256-GCM, stored as "iv:authTag:cipherText" (base64 parts) – the same format
 * and key derivation as the midterm API, so secrets it saved can still be read.
 * The key is SHA-256 of TWO_FACTOR_ENCRYPTION_KEY: never change it once users have 2FA.
 */
const ALGORITHM = 'aes-256-gcm';

/**
 * @param keySource the value of TWO_FACTOR_ENCRYPTION_KEY
 * @returns a 32-byte key
 */
const toKey = (keySource: string): Buffer =>
  createHash('sha256').update(keySource).digest();

/**
 * @param plainText the base32 TOTP secret
 * @param keySource the value of TWO_FACTOR_ENCRYPTION_KEY
 * @returns "iv:authTag:cipherText"
 */
export function encryptSecret(plainText: string, keySource: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, toKey(keySource), iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, 'utf8'),
    cipher.final(),
  ]);
  return [iv, cipher.getAuthTag(), encrypted]
    .map((part) => part.toString('base64'))
    .join(':');
}

/**
 * @param payload "iv:authTag:cipherText"
 * @param keySource the value of TWO_FACTOR_ENCRYPTION_KEY
 * @returns the base32 TOTP secret
 * @throws Error when the key is wrong or the value was changed (GCM checks it)
 */
export function decryptSecret(payload: string, keySource: string): string {
  const [iv, authTag, encrypted] = payload
    .split(':')
    .map((part) => Buffer.from(part, 'base64'));
  const decipher = createDecipheriv(ALGORITHM, toKey(keySource), iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
    'utf8',
  );
}
