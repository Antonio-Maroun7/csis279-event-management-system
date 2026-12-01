import {
  base32Decode,
  base32Encode,
  generateCode,
  generateSecret,
  otpauthUrl,
  verifyCode,
} from './totp.js';
import { decryptSecret, encryptSecret } from './secret-cipher.js';

// RFC 6238 appendix B test vectors (SHA-1, secret "12345678901234567890"),
// keeping the last 6 of the 8 digits given there
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));
const RFC_VECTORS: [number, string][] = [
  [59, '287082'],
  [1111111109, '081804'],
  [1111111111, '050471'],
  [1234567890, '005924'],
  [2000000000, '279037'],
  [20000000000, '353130'],
];

describe('totp', () => {
  it.each(RFC_VECTORS)(
    'matches RFC 6238 at %i seconds',
    (seconds, expected) => {
      expect(generateCode(RFC_SECRET, seconds * 1000)).toBe(expected);
    },
  );

  it('base32 round-trips and ignores case, spaces and padding', () => {
    const bytes = Buffer.from('hello 2FA');
    const text = base32Encode(bytes);
    expect(base32Decode(text)).toEqual(bytes);
    expect(base32Decode(`${text.toLowerCase()} ==`)).toEqual(bytes);
  });

  it('accepts the codes 30 seconds before and after, not 60', () => {
    const secret = generateSecret();
    const now = 1_700_000_000_000;
    expect(verifyCode(secret, generateCode(secret, now - 30_000), now)).toBe(
      true,
    );
    expect(verifyCode(secret, generateCode(secret, now + 30_000), now)).toBe(
      true,
    );
    expect(verifyCode(secret, generateCode(secret, now - 60_000), now)).toBe(
      false,
    );
    expect(verifyCode(secret, '12345', now)).toBe(false);
  });

  it('builds the otpauth URL for the QR code', () => {
    expect(otpauthUrl('JBSWY3DPEHPK3PXP', 'sara@mail.com')).toBe(
      'otpauth://totp/EventFlow:sara%40mail.com?secret=JBSWY3DPEHPK3PXP&issuer=EventFlow&algorithm=SHA1&digits=6&period=30',
    );
  });
});

describe('secret-cipher', () => {
  it('decrypts what it encrypted, and refuses a wrong key', () => {
    const stored = encryptSecret('JBSWY3DPEHPK3PXP', 'key-one');
    expect(stored.split(':')).toHaveLength(3);
    expect(decryptSecret(stored, 'key-one')).toBe('JBSWY3DPEHPK3PXP');
    expect(() => decryptSecret(stored, 'key-two')).toThrow();
  });
});
