import { and, eq, isNull } from 'drizzle-orm';
import type { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../auth/auth.types.js';
import { contactDepartures, contacts } from '../db/schema/index.js';
import type { Tx } from '../db/tx-runner.js';
import type { Move } from './caretaker-move.service.js';

export interface NewPartner {
  accountId: string;
  /** Proved with a code in the registration (decision 116). */
  email: string;
  /** Null for a Platinum, who has no sponsor. */
  sponsorAccountId: string | null;
  /** The record the registration link was made for. */
  contactId?: string | null;
}

/**
 * A contact who joins the structure becomes a Partner record, and their
 * sponsor looks after them. If that is somebody else than before, the person
 * leaves the earlier list and only a note stays there (decision 151).
 */
export async function linkContactToAccount(
  tx: Tx,
  audit: AuditService,
  partner: NewPartner,
  meta: RequestMeta,
): Promise<Move | null> {
  const free = and(isNull(contacts.accountId), isNull(contacts.anonymizedAt));
  const find = async (where: ReturnType<typeof eq>) =>
    (await tx.select().from(contacts).where(and(where, free)).for('update'))[0];
  // The proved address says who it is; the link only helps when the record
  // has no address, or another one.
  const row =
    (await find(eq(contacts.email, partner.email))) ??
    (partner.contactId
      ? await find(eq(contacts.id, partner.contactId))
      : undefined);
  if (!row) return null;

  const previous = row.caretakerAccountId;
  await tx
    .update(contacts)
    .set({
      stage: 'PARTNER',
      accountId: partner.accountId,
      caretakerAccountId: partner.sponsorAccountId,
      inheritedAt: null,
      confirmedAt:
        row.email === partner.email
          ? (row.confirmedAt ?? new Date())
          : row.confirmedAt,
    })
    .where(eq(contacts.id, row.id));
  if (previous && previous !== partner.sponsorAccountId) {
    await tx
      .insert(contactDepartures)
      .values({ accountId: previous, contactId: row.id });
  }
  await audit.record(tx, {
    actorAccountId: partner.accountId,
    action: 'contact.partner.join',
    objectType: 'contact',
    objectId: row.id,
    contactId: row.id,
    before: { stage: row.stage, caretakerAccountId: previous },
    after: { stage: 'PARTNER', caretakerAccountId: partner.sponsorAccountId },
    meta,
  });
  const next = partner.sponsorAccountId;
  return previous && previous !== next
    ? { row, previous, next, tellPrevious: true }
    : null;
}
