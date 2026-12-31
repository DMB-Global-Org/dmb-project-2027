import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext, RequestMeta } from '../auth/auth.types.js';
import { can } from '../authz/can.js';
import type { Decision } from '../authz/types.js';
import { appError } from '../common/graphql-error.js';
import { DB, type Database } from '../db/database.tokens.js';
import { orgTables } from '../db/org/org-tables.js';
import {
  accounts,
  contacts,
  partnerRuleAcceptances,
} from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import { RelationLoader } from '../structure/relation-loader.js';
import { CaretakerMoveService } from './caretaker-move.service.js';
import { ContactSettingsService } from './contact-settings.service.js';
import { partnerName } from './partner-name.js';

type Row = typeof contacts.$inferSelect;

export interface Person {
  id: string;
  name: string;
}

/** A care Partner passes people on, or their Platinum does (decision 141). */
@Injectable()
export class ContactHandoverService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tx: TxRunner,
    private readonly audit: AuditService,
    private readonly relations: RelationLoader,
    private readonly moves: CaretakerMoveService,
    private readonly settings: ContactSettingsService,
  ) {}

  /** Whom the e-mail names, to be checked before handing over. */
  recipient(
    auth: AuthContext,
    contactId: string,
    email: string,
  ): Promise<Person> {
    return this.tx.run(async (tx) => {
      await this.mayHandOver(tx, auth, contactId);
      return this.byEmail(tx, auth, email);
    });
  }

  async handOver(
    auth: AuthContext,
    contactId: string,
    email: string,
    meta: RequestMeta,
  ): Promise<void> {
    await this.tx.run(async (tx) => {
      const row = await this.mayHandOver(tx, auth, contactId);
      const next = await this.byEmail(tx, auth, email);
      await this.move(
        tx,
        auth,
        'contact.caretaker.handover',
        row,
        next.id,
        meta,
      );
    });
  }

  /**
   * The people of a blocked Partner by name only, and whom they may go to; null
   * when the caller may not reassign them or there is nobody to reassign.
   */
  async reassignable(
    auth: AuthContext,
    accountId: string,
  ): Promise<{ contacts: Person[]; recipients: Person[] } | null> {
    const loaded = await this.relations.targetFacts(auth, accountId);
    if (
      !loaded ||
      !can(auth.actor, { action: 'CONTACT_REASSIGN', target: loaded.facts })
        .allowed
    ) {
      return null;
    }
    const rows = await this.db
      .select()
      .from(contacts)
      .where(passable(accountId));
    if (rows.length === 0) return null;
    return {
      contacts: rows
        .map((r) => ({
          id: r.id,
          name: [r.firstName, r.lastName].filter(Boolean).join(' '),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      recipients: await this.recipients(this.db, loaded.orgSchema),
    };
  }

  async reassign(
    auth: AuthContext,
    accountId: string,
    contactIds: string[],
    recipientId: string,
    meta: RequestMeta,
  ): Promise<void> {
    await this.tx.run(async (tx) => {
      const loaded = await this.relations.targetFacts(auth, accountId, tx, {
        lock: true,
      });
      if (!loaded) throw appError('NOT_FOUND');
      assertAllowed(
        can(auth.actor, { action: 'CONTACT_REASSIGN', target: loaded.facts }),
      );
      const recipients = await this.recipients(tx, loaded.orgSchema);
      if (!recipients.some((r) => r.id === recipientId)) {
        throw appError('HANDOVER_RECIPIENT');
      }
      const rows = await tx
        .select()
        .from(contacts)
        .where(and(passable(accountId), inArray(contacts.id, contactIds)))
        .for('update');
      if (rows.length !== new Set(contactIds).size) throw appError('NOT_FOUND');
      for (const row of rows) {
        await this.move(
          tx,
          auth,
          'contact.caretaker.reassign',
          row,
          recipientId,
          meta,
        );
      }
    });
  }

  private async move(
    tx: Tx,
    auth: AuthContext,
    action: string,
    row: Row,
    next: string,
    meta: RequestMeta,
  ): Promise<void> {
    const previous = row.caretakerAccountId;
    await tx
      .update(contacts)
      .set({ caretakerAccountId: next, inheritedAt: null })
      .where(eq(contacts.id, row.id));
    const move = { row, previous, next, tellPrevious: false };
    await this.moves.record(tx, move, 'HANDED_TO_YOU');
    await this.moves.email(tx, move);
    await this.audit.record(tx, {
      actorAccountId: auth.accountId,
      action,
      objectType: 'contact',
      objectId: row.id,
      contactId: row.id,
      before: { caretakerAccountId: previous },
      after: { caretakerAccountId: next },
      meta,
    });
  }

  private async mayHandOver(
    tx: Tx,
    auth: AuthContext,
    contactId: string,
  ): Promise<Row> {
    const [row] = await tx
      .select()
      .from(contacts)
      .where(eq(contacts.id, contactId))
      .for('update');
    if (!row) throw appError('NOT_FOUND');
    assertAllowed(
      can(auth.actor, {
        action: 'CONTACT_HAND_OVER',
        contact: {
          isCaretaker: row.caretakerAccountId === auth.accountId,
          confirmed: row.confirmedAt !== null,
          anonymized: row.anonymizedAt !== null,
        },
        isPartner: row.accountId !== null,
      }),
    );
    return row;
  }

  /** One answer for "no such account" and "cannot take contacts". */
  private async byEmail(
    tx: Tx,
    auth: AuthContext,
    email: string,
  ): Promise<Person> {
    const [account] = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.email, email));
    const found =
      account?.orgSchema && account.id !== auth.accountId
        ? await this.recipients(tx, account.orgSchema, account.id)
        : [];
    if (!found[0]) throw appError('HANDOVER_RECIPIENT');
    return found[0];
  }

  /** Active Partners who accepted the rules: they may keep contacts. */
  private async recipients(
    executor: Database | Tx,
    orgSchema: string,
    accountId?: string,
  ): Promise<Person[]> {
    const rules = (await this.settings.currentTexts()).find(
      (t) => t.kind === 'PARTNER_RULES',
    );
    if (!rules) return [];
    const { partners } = orgTables(orgSchema);
    const found = await executor
      .select({ id: partners.accountId })
      .from(partners)
      .innerJoin(
        partnerRuleAcceptances,
        and(
          eq(partnerRuleAcceptances.accountId, partners.accountId),
          eq(partnerRuleAcceptances.textId, rules.id),
        ),
      )
      .where(
        and(
          eq(partners.state, 'ACTIVE'),
          accountId ? eq(partners.accountId, accountId) : undefined,
        ),
      );
    const people: Person[] = [];
    // One at a time: a transaction has a single connection.
    for (const { id } of found) {
      people.push({ id, name: await partnerName(executor, id) });
    }
    return people.sort((a, b) => a.name.localeCompare(b.name));
  }
}

/** Contacts and Customers of an account; a Partner record stays. */
const passable = (accountId: string) =>
  and(
    eq(contacts.caretakerAccountId, accountId),
    isNull(contacts.accountId),
    isNull(contacts.anonymizedAt),
  );

function assertAllowed(decision: Decision): void {
  if (decision.allowed) return;
  // Somebody else's contact looks like no contact at all.
  if (
    decision.reason === 'not_caretaker' ||
    decision.reason === 'contact_anonymized'
  ) {
    throw appError('NOT_FOUND');
  }
  throw appError('FORBIDDEN', { reason: decision.reason });
}
