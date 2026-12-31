import { eq, sql } from 'drizzle-orm';
import { destroyContactKey } from '../audit/contact-seal.js';
import {
  contactEmailTokens,
  contactFormNotices,
  contactInterests,
  contacts,
  invitations,
} from '../db/schema/index.js';
import type { Tx } from '../db/tx-runner.js';

/** A registration link made for the person must not keep their address. */
async function scrubInvitations(tx: Tx, contactId: string): Promise<void> {
  await tx
    .update(invitations)
    .set({
      recipientEmail: sql`case when ${invitations.recipientEmail} is null then null else 'removed' end`,
      recipientPhone: sql`case when ${invitations.recipientPhone} is null then null else 'removed' end`,
      expiresAt: sql`least(${invitations.expiresAt}, now())`,
    })
    .where(eq(invitations.contactId, contactId));
}

/**
 * Removes an entry nobody confirmed. Its key goes with it, so the log keeps
 * nothing readable.
 */
export async function removeContact(tx: Tx, id: string): Promise<void> {
  await scrubInvitations(tx, id);
  await tx.delete(contacts).where(eq(contacts.id, id));
}

/** What happened stays, about nobody (rule 9). Irreversible. */
export async function anonymizeContact(tx: Tx, id: string): Promise<void> {
  await scrubInvitations(tx, id);
  await tx.delete(contactInterests).where(eq(contactInterests.contactId, id));
  await tx
    .delete(contactEmailTokens)
    .where(eq(contactEmailTokens.contactId, id));
  await tx
    .update(contacts)
    .set({
      firstName: null,
      lastName: null,
      email: null,
      phone: null,
      socialLinks: {},
      amwayCustomerNumber: null,
      amwayCustomerCountry: null,
      caretakerAccountId: null,
      anonymizedAt: new Date(),
    })
    .where(eq(contacts.id, id));
  await tx
    .delete(contactFormNotices)
    .where(eq(contactFormNotices.contactId, id));
  await destroyContactKey(tx, id);
}
