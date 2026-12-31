import { Injectable } from '@nestjs/common';
import { desc, and, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../auth/auth.types.js';
import { hashSessionToken as hashToken } from '../auth/session.service.js';
import { appError } from '../common/graphql-error.js';
import {
  contactEvents,
  accounts,
  consents,
  consentTexts,
  contactEmailTokens,
  contactFormNotices,
  contacts,
  type ConsentTextKind,
} from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import { anonymizeContact } from './anonymize.js';
import { ContactMailService } from './contact-mail.service.js';
import { ContactSettingsService } from './contact-settings.service.js';
import { FORM_LIMITS, FormThrottle } from './form-throttle.js';
import { partnerName } from './partner-name.js';
import type { MyData } from './self-service.models.js';
import type { MyDataValues } from './self-service.schemas.js';

const ACCESS_MINUTES = 60;
export const ACCESS_PER_ADDRESS = 3;
export const MARKETING_KINDS = [
  'MARKETING_EMAIL',
  'MARKETING_PARTNER',
] as const;
export type MarketingKind = (typeof MARKETING_KINDS)[number];

type Row = typeof contacts.$inferSelect;

/**
 * Contacts and customers look after their own record without a password: a
 * link sent to their address opens it for an hour.
 */
@Injectable()
export class SelfService {
  constructor(
    private readonly tx: TxRunner,
    private readonly audit: AuditService,
    private readonly mail: ContactMailService,
    private readonly settings: ContactSettingsService,
    private readonly throttle: FormThrottle,
  ) {}

  /** Says nothing about whether the address is known. */
  async requestLink(email: string, meta: RequestMeta): Promise<void> {
    this.count(`access-ip:${meta.ip}`, FORM_LIMITS.perIp);
    this.count(`access:${email}`, ACCESS_PER_ADDRESS);
    await this.tx.run(async (tx) => {
      // A Partner signs in with their account instead.
      const [row] = await tx
        .select()
        .from(contacts)
        .where(and(eq(contacts.email, email), isNull(contacts.accountId)));
      if (!row) return;
      await this.mail.send(
        tx,
        'ACCESS',
        { ...row, email },
        row.caretakerAccountId,
      );
    });
  }

  /**
   * The record behind a link, or null. Opening it proves the mailbox: the
   * address is confirmed, and a new one takes over.
   */
  open(token: string, meta: RequestMeta): Promise<MyData | null> {
    return this.tx.run(async (tx) => {
      const found = await this.find(tx, token);
      if (!found) return null;
      const { link } = found;
      let { row } = found;
      if (link.email !== row.email) {
        if (await this.taken(tx, link.email, row.id)) return null;
        if (row.email) await this.mail.forget(tx, row.email);
        await this.record(tx, 'contact.email.change', row.id, meta, {
          before: { email: row.email },
          after: { email: link.email },
        });
        row = await this.set(tx, row.id, {
          email: link.email,
          confirmedAt: new Date(),
        });
        // Links sent to the old address stop working.
        await tx
          .delete(contactEmailTokens)
          .where(
            and(
              eq(contactEmailTokens.contactId, row.id),
              ne(contactEmailTokens.tokenHash, link.tokenHash),
            ),
          );
      } else if (!row.confirmedAt) {
        row = await this.set(tx, row.id, { confirmedAt: new Date() });
        await this.record(tx, 'contact.confirm', row.id, meta, {});
      }
      return this.view(tx, row);
    });
  }

  /**
   * Saves what the person changed. A new address takes over only once the
   * link sent to it is opened; true means such a link is on its way.
   */
  async update(
    token: string,
    input: MyDataValues,
    meta: RequestMeta,
  ): Promise<boolean> {
    return this.tx.run(async (tx) => {
      const { row } = await this.required(tx, token);
      const after = {
        firstName: input.firstName,
        lastName: input.lastName || null,
        phone: input.phone || null,
        locale: input.locale,
      };
      const updated = await this.set(tx, row.id, after);
      await this.record(tx, 'contact.self.update', row.id, meta, {
        before: {
          firstName: row.firstName,
          lastName: row.lastName,
          phone: row.phone,
          locale: row.locale,
        },
        after,
      });
      if (input.email === row.email) return false;
      this.count(`access:${input.email}`, ACCESS_PER_ADDRESS);
      await tx
        .delete(contactEmailTokens)
        .where(
          and(
            eq(contactEmailTokens.contactId, row.id),
            eq(contactEmailTokens.purpose, 'EMAIL'),
          ),
        );
      // Somebody else's address gets nothing, and the answer is the same.
      if (!(await this.taken(tx, input.email, row.id))) {
        await this.mail.send(
          tx,
          'ACCESS',
          { ...updated, email: input.email },
          row.caretakerAccountId,
          true,
        );
      }
      return true;
    });
  }

  /** Gives or withdraws one of the two marketing consents (decision 138). */
  async setConsent(
    token: string,
    kind: MarketingKind,
    given: boolean,
    accepted: boolean,
    meta: RequestMeta,
  ): Promise<MyData> {
    return this.tx.run(async (tx) => {
      const { row } = await this.required(tx, token);
      const held = await this.held(tx, row.id);
      const ids = held.filter((h) => h.kind === kind).map((h) => h.id);
      if (!given) {
        if (ids.length > 0) {
          await tx
            .update(consents)
            .set({ withdrawnAt: new Date() })
            .where(inArray(consents.id, ids));
          await this.record(tx, 'contact.consent.withdraw', row.id, meta, {
            after: { consents: [kind] },
          });
        }
        return this.view(tx, row);
      }
      if (ids.length > 0) return this.view(tx, row);

      const wanted: ConsentTextKind[] = [kind];
      let current = row;
      if (this.needsAcceptance(row, held)) {
        if (!accepted) {
          throw appError('VALIDATION_FAILED', { field: 'accepted' });
        }
        wanted.push('REGULATIONS', 'DATA_NOTICE');
        current = await this.set(tx, row.id, {
          ageConfirmedAt: row.ageConfirmedAt ?? new Date(),
        });
      }
      const texts = await this.settings.currentTexts();
      const add = wanted
        .filter((k) => !held.some((h) => h.kind === k))
        .map((k) => texts.find((t) => t.kind === k));
      if (add.some((t) => !t)) throw appError('FORM_UNAVAILABLE');
      await tx.insert(consents).values(
        add.map((t) => ({
          contactId: row.id,
          textId: t!.id,
          channel: 'SELF_SERVICE' as const,
        })),
      );
      await this.record(tx, 'contact.consent', row.id, meta, {
        after: { consents: add.map((t) => t!.kind) },
      });
      return this.view(tx, current);
    });
  }

  /** Deleting is anonymizing everywhere (rule 9). */
  async remove(token: string, meta: RequestMeta): Promise<void> {
    await this.tx.run(async (tx) => {
      const { row } = await this.required(tx, token);
      await this.record(tx, 'contact.self.delete', row.id, meta, {});
      if (row.email) await this.mail.forget(tx, row.email);
      await anonymizeContact(tx, row.id);
      // Told that somebody left, not who: their name is gone with the rest.
      if (row.caretakerAccountId) {
        await tx.insert(contactFormNotices).values({
          accountId: row.caretakerAccountId,
          kind: 'SELF_DELETED',
          name: '',
        });
      }
    });
  }

  private count(key: string, limit: number): void {
    if (this.throttle.isBlocked(key, limit)) {
      throw appError('TOO_MANY_ATTEMPTS');
    }
    this.throttle.recordFailure(key);
  }

  /** The contact of a working link, locked for the transaction. */
  private async find(tx: Tx, token: string) {
    const [link] = await tx
      .select()
      .from(contactEmailTokens)
      .where(eq(contactEmailTokens.tokenHash, hashToken(token)));
    const limit = Date.now() - ACCESS_MINUTES * 60 * 1000;
    if (link?.purpose !== 'ACCESS' && link?.purpose !== 'EMAIL') return null;
    if (link.createdAt.getTime() < limit) return null;
    const [row] = await tx
      .select()
      .from(contacts)
      .where(eq(contacts.id, link.contactId))
      .for('update');
    if (!row || row.anonymizedAt || row.accountId) return null;
    // A plain link dies with its address; only an EMAIL one brings a new one.
    if (link.purpose === 'ACCESS' && link.email !== row.email) return null;
    return { link, row };
  }

  /** For changes: the link must still work and have been opened. */
  private async required(tx: Tx, token: string) {
    const found = await this.find(tx, token);
    if (!found || found.link.email !== found.row.email) {
      throw appError('NOT_FOUND');
    }
    return found;
  }

  private async taken(tx: Tx, email: string, id: string): Promise<boolean> {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`contact:${email}`}))`,
    );
    const [partner] = await tx
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.email, email));
    const [other] = await tx
      .select({ id: contacts.id })
      .from(contacts)
      .where(and(eq(contacts.email, email), ne(contacts.id, id)));
    return Boolean(partner ?? other);
  }

  private async set(tx: Tx, id: string, values: Partial<Row>): Promise<Row> {
    const [row] = await tx
      .update(contacts)
      .set(values)
      .where(eq(contacts.id, id))
      .returning();
    return row!;
  }

  /** Consents still in force, with their kind. */
  private held(tx: Tx, contactId: string) {
    return tx
      .select({ id: consents.id, kind: consentTexts.kind })
      .from(consents)
      .innerJoin(consentTexts, eq(consentTexts.id, consents.textId))
      .where(
        and(eq(consents.contactId, contactId), isNull(consents.withdrawnAt)),
      );
  }

  private needsAcceptance(row: Row, held: { kind: ConsentTextKind }[]) {
    return !row.ageConfirmedAt || !held.some((h) => h.kind === 'REGULATIONS');
  }

  private async view(tx: Tx, row: Row): Promise<MyData> {
    const held = await this.held(tx, row.id);
    const texts = await this.settings.currentTexts();
    const happened = await tx
      .select()
      .from(contactEvents)
      .where(eq(contactEvents.contactId, row.id))
      .orderBy(desc(contactEvents.happenedOn), desc(contactEvents.createdAt));
    // One at a time: the transaction has a single connection.
    const names = new Map<string, string>();
    for (const { partnerAccountId } of happened) {
      if (!names.has(partnerAccountId)) {
        names.set(partnerAccountId, await partnerName(tx, partnerAccountId));
      }
    }
    return {
      events: happened.map((e) => ({
        kind: e.kind,
        happenedOn: e.happenedOn,
        testConsent: e.testConsent,
        partnerName: names.get(e.partnerAccountId) ?? '',
      })),
      firstName: row.firstName ?? '',
      lastName: row.lastName ?? '',
      email: row.email ?? '',
      phone: row.phone ?? '',
      locale: row.locale,
      partnerName: row.caretakerAccountId
        ? await partnerName(tx, row.caretakerAccountId)
        : '',
      needsAcceptance: this.needsAcceptance(row, held),
      consents: MARKETING_KINDS.flatMap((kind) => {
        const text = texts.find((t) => t.kind === kind);
        const given = held.some((h) => h.kind === kind);
        return text ? [{ kind, textId: text.id, given }] : [];
      }),
    };
  }

  /** The person acts for themselves: no account in the log. */
  private record(
    tx: Tx,
    action: string,
    contactId: string,
    meta: RequestMeta,
    change: { before?: unknown; after?: unknown },
  ): Promise<void> {
    return this.audit.record(tx, {
      actorAccountId: null,
      action,
      objectType: 'contact',
      objectId: contactId,
      contactId,
      ...change,
      meta,
    });
  }
}
