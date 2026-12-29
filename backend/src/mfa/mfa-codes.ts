import { createHash, randomBytes, randomInt } from 'node:crypto';

export const RECOVERY_CODE_COUNT = 10;
// No 0/o, 1/l/i: the codes are copied by hand.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

export const newToken = (): string => randomBytes(32).toString('base64url');

export const newEmailCode = (): string =>
  String(randomInt(0, 1_000_000)).padStart(6, '0');

/** Tied to the challenge, so a code cannot be moved to another one. */
export const hashEmailCode = (token: string, code: string): string =>
  hashToken(`${token}\n${code}`);

/** Ten characters shown as `xxxxx-xxxxx` (about 50 bits). */
export function newRecoveryCode(): string {
  const chars = Array.from(
    { length: 10 },
    () => ALPHABET[randomInt(0, ALPHABET.length)],
  ).join('');
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

/** Case, spaces and the dash do not matter when typing a recovery code. */
export const hashRecoveryCode = (code: string): string =>
  hashToken(code.toLowerCase().replace(/[\s-]/g, ''));

export const isEmailCode = (entry: string): boolean => /^\d{6}$/.test(entry);
