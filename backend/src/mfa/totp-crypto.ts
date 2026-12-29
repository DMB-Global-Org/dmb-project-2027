import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

/** AES-256-GCM, bound to the account so a secret cannot move to another row. */
export function encryptSecret(
  key: Buffer,
  secret: string,
  accountId: string,
): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(accountId));
  const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data]
    .map((part) => part.toString('base64'))
    .join('.');
}

/** Null when the key, the account or the text is not the right one. */
export function decryptSecret(
  key: Buffer,
  encrypted: string,
  accountId: string,
): string | null {
  try {
    const [iv, tag, data] = encrypted
      .split('.')
      .map((part) => Buffer.from(part, 'base64'));
    const decipher = createDecipheriv('aes-256-gcm', key, iv!, {
      authTagLength: 16,
    });
    decipher.setAAD(Buffer.from(accountId));
    decipher.setAuthTag(tag!);
    return Buffer.concat([
      decipher.update(data!),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return null;
  }
}

/**
 * The key from the environment. Without one, development uses a fixed key and
 * production has no authenticator apps.
 */
export function totpKey(
  configured: string | undefined,
  production: boolean,
): Buffer | null {
  if (configured) return Buffer.from(configured, 'base64');
  if (production) return null;
  return createHash('sha256').update('dmb development totp key').digest();
}
