import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, ne } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { ActorService } from '../auth/actor.service.js';
import type { RequestMeta } from '../auth/auth.types.js';
import { hashSessionToken as hashToken } from '../auth/session.service.js';
import { DB, type Database } from '../db/database.tokens.js';
import {
  consents,
  consentTexts,
  contactDepartures,
  contactEmailTokens,
  contactFormNotices,
  contacts,
} from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import { partnerName } from './partner-name.js';

const LINK_DAYS = 30;

/** Links made before this no longer work. */
export const caretakerLinkLimit = () =>
  new Date(Date.now() - LINK_DAYS * 24 * 60 * 60 * 1000);

/**
 * The person moves to the Partner whose form they filled in (decision 162).
 * Nothing changes until they confirm it with the link from the e-mail.
 */
@Injectable()
export class CaretakerChangeService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tx: TxRunner,
    private readonly audit: AuditService,
    private readonly actors: ActorService,
  ) {}

  /** Whom the link offers, or null for a link that no longer works. */
  async offer(token: string): Promise<{ partnerName: string } | null> {
    return this.tx.run(async (tx) => {
      const found = await this.find(tx, token);
      return found
        ? {
            partnerName: await partnerName(tx, found.change.caretakerAccountId),
          }
        : null;
    });
  }

  /** The person's yes; false for a link that no longer works. */
  async accept(token: string, meta: RequestMeta): Promise<boolean> {
    return this.tx.run(async (tx) => {
      const found = await this.find(tx, token);
      if (!found) return false;
      const { row, change, tokenHash } = found;
      const next = change.caretakerAccountId;
      // Confirming again says the same thing.
      if (row.caretakerAccountId === next) return true;
      const previous = row.caretakerAccountId;
      const now = new Date();

      await tx
        .update(contacts)
        .set({
          caretakerAccountId: next,
          inheritedAt: null,
          // The click proves the address.
          confirmedAt: row.confirmedAt ?? now,
          ageConfirmedAt: row.ageConfirmedAt ?? now,
        })
        .where(eq(contacts.id, row.id));
      await this.addConsents(tx, row.id, change.textIds, change.channel);

      // An older offer must not move the person again later.
      await tx
        .delete(contactEmailTokens)
        .where(
          and(
            eq(contactEmailTokens.contactId, row.id),
            eq(contactEmailTokens.purpose, 'CARETAKER'),
            ne(contactEmailTokens.tokenHash, tokenHash),
          ),
        );
      await tx
        .delete(contactDepartures)
        .where(
          and(
            eq(contactDepartures.contactId, row.id),
            eq(contactDepartures.accountId, next),
          ),
        );
      if (previous) {
        await tx
          .insert(contactDepartures)
          .values({ accountId: previous, contactId: row.id });
      }
      await tx.insert(contactFormNotices).values({
        accountId: next,
        contactId: row.id,
        kind: 'CHANGED_TO_YOU',
        name: [row.firstName, row.lastName].filter(Boolean).join(' '),
      });
      await this.audit.record(tx, {
        actorAccountId: null,
        action: 'contact.caretaker.change',
        objectType: 'contact',
        objectId: row.id,
        contactId: row.id,
        before: { caretakerAccountId: previous },
        after: { caretakerAccountId: next },
        meta,
      });
      return true;
    });
  }

  private async find(tx: Tx, token: string) {
    const [link] = await tx
      .select()
      .from(contactEmailTokens)
      .where(eq(contactEmailTokens.tokenHash, hashToken(token)));
    if (link?.purpose !== 'CARETAKER' || !link.change) return null;
    if (link.createdAt < caretakerLinkLimit()) return null;
    const [row] = await tx
      .select()
      .from(contacts)
      .where(eq(contacts.id, link.contactId))
      .for('update');
    if (!row || row.email !== link.email) return null;
    if (row.anonymizedAt || row.accountId) return null;
    const partner = await this.actors.load(link.change.caretakerAccountId);
    if (partner?.actor.state !== 'ACTIVE') return null;
    return { row, change: link.change, tokenHash: link.tokenHash };
  }

  /** What the person agreed to on the new form and does not hold yet. */
  private async addConsents(
    tx: Tx,
    contactId: string,
    textIds: string[],
    channel: 'FORM_QR' | 'FORM_GUEST',
  ): Promise<void> {
    if (textIds.length === 0) return;
    const held = await tx
      .select({ textId: consents.textId })
      .from(consents)
      .where(eq(consents.contactId, contactId));
    const texts = await tx
      .select({ id: consentTexts.id })
      .from(consentTexts)
      .where(inArray(consentTexts.id, textIds));
    const added = texts.filter((t) => !held.some((h) => h.textId === t.id));
    if (added.length === 0) return;
    await tx
      .insert(consents)
      .values(added.map((t) => ({ contactId, textId: t.id, channel })));
  }
}
