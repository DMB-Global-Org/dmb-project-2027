import { randomBytes } from 'node:crypto';
import { decryptSecret, encryptSecret, totpKey } from './totp-crypto.js';
import { newTotpSecret, totpFor, totpStep } from './totp.js';

// The secret of the SHA-1 test vectors of RFC 6238.
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('authenticator app codes', () => {
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1234567890, '005924'],
    [2000000000, '279037'],
  ])('match RFC 6238 at %i s', (seconds, code) => {
    const now = new Date(seconds * 1000);
    expect(totpStep(RFC_SECRET, code, now)).toBe(Math.floor(seconds / 30));
  });

  it('accept one step of clock difference, not two', () => {
    const secret = newTotpSecret();
    const now = new Date('2026-12-29T12:00:00Z');
    const at = (offset: number) =>
      totpFor(secret, 'a').generate({
        timestamp: now.getTime() + offset * 1000,
      });
    expect(totpStep(secret, at(-30), now)).not.toBeNull();
    expect(totpStep(secret, at(30), now)).not.toBeNull();
    expect(totpStep(secret, at(-90), now)).toBeNull();
    expect(totpStep(secret, 'abcdef', now)).toBeNull();
  });
});

describe('secrets at rest', () => {
  const key = randomBytes(32);

  it('come back only with the same key and account', () => {
    const encrypted = encryptSecret(key, RFC_SECRET, 'account-1');
    expect(encrypted).not.toContain(RFC_SECRET);
    expect(decryptSecret(key, encrypted, 'account-1')).toBe(RFC_SECRET);
    expect(decryptSecret(key, encrypted, 'account-2')).toBeNull();
    expect(decryptSecret(randomBytes(32), encrypted, 'account-1')).toBeNull();
    expect(decryptSecret(key, 'garbage', 'account-1')).toBeNull();
  });

  it('have no key in production unless one is set', () => {
    expect(totpKey(undefined, true)).toBeNull();
    expect(totpKey(undefined, false)).toHaveLength(32);
    expect(totpKey(key.toString('base64'), true)).toEqual(key);
  });
});
