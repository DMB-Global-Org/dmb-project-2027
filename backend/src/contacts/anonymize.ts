import { eq } from 'drizzle-orm';
import { destroyContactKey } from '../audit/contact-seal.js';
import {
  contactEmailTokens,
  contactFormNotices,
  contactInterests,
  contacts,
} from '../db/schema/index.js';
import type { Tx } from '../db/tx-runner.js';

/** What happened stays, about nobody (rule 9). Irreversible. */
export async function anonymizeContact(tx: Tx, id: string): Promise<void> {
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
