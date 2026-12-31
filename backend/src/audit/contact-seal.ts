import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Database } from '../db/database.tokens.js';
import { contactKeys } from '../db/schema/index.js';
import type { Tx } from '../db/tx-runner.js';
import { decryptSecret, encryptSecret } from '../mfa/totp-crypto.js';

/** What the log keeps about a person, readable only while their key exists. */
export interface SealedContent {
  before: unknown;
  after: unknown;
  ip: string | null;
  userAgent: string | null;
}

async function findKey(
  executor: Database | Tx,
  contactId: string,
): Promise<Buffer | null> {
  const [row] = await executor
    .select({ key: contactKeys.key })
    .from(contactKeys)
    .where(eq(contactKeys.contactId, contactId));
  return row ? Buffer.from(row.key, 'base64') : null;
}

export async function sealEntry(
  executor: Database | Tx,
  contactId: string,
  content: SealedContent,
): Promise<string> {
  // Two writers may meet on a new person: the first key wins.
  await executor
    .insert(contactKeys)
    .values({ contactId, key: randomBytes(32).toString('base64') })
    .onConflictDoNothing();
  const key = await findKey(executor, contactId);
  if (!key) throw new Error('Contact key is missing');
  return encryptSecret(key, JSON.stringify(content), contactId);
}

/** Null once the person was anonymized. */
export async function openEntry(
  executor: Database | Tx,
  contactId: string,
  sealed: string,
): Promise<SealedContent | null> {
  const key = await findKey(executor, contactId);
  const text = key && decryptSecret(key, sealed, contactId);
  return text ? (JSON.parse(text) as SealedContent) : null;
}

/** Makes every sealed entry about the person unreadable, for good. */
export async function destroyContactKey(
  executor: Database | Tx,
  contactId: string,
): Promise<void> {
  await executor
    .delete(contactKeys)
    .where(eq(contactKeys.contactId, contactId));
}
