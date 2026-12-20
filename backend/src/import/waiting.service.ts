import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext, RequestMeta } from '../auth/auth.types.js';
import { can } from '../authz/can.js';
import { appError } from '../common/graphql-error.js';
import type { Locale } from '../common/locales.js';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../db/database.tokens.js';
import { orgTables } from '../db/org/org-tables.js';
import {
  importWaiting,
  invitations,
  type ImportWaitingRow,
} from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import {
  hashInvitationToken,
  INVITATION_TTL_MS,
  newInvitationToken,
} from '../invitations/invitation-token.js';
import { assertAllowed } from '../invitations/invitations.service.js';
import { PlacementService } from '../structure/placement.service.js';
import { RelationLoader } from '../structure/relation-loader.js';
import { ImportService } from './import.service.js';

/**
 * The waiting room of the import (decision 101): people whose e-mail could not
 * be used. The upline lists them, creates a registration link for each (the
 * link is shown once, like every registration link), types in their e-mail
 * (decision 107) or discards the entry.
 */
@Injectable()
export class WaitingService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tx: TxRunner,
    private readonly relations: RelationLoader,
    private readonly audit: AuditService,
    private readonly config: ConfigService<Env, true>,
    private readonly imports: ImportService,
    private readonly placement: PlacementService,
  ) {}

  /** Open entries of the caller's scope (a SuperAdministrator: of every organization). */
  async list(auth: AuthContext): Promise<ImportWaitingRow[]> {
    assertAllowed(can(auth.actor, { action: 'VIEW_STRUCTURE' }));
    const superAdmin = auth.actor.role === 'SUPER_ADMINISTRATOR';
    if (!superAdmin && !auth.orgSchema) return [];
    const rows = await this.db
      .select()
      .from(importWaiting)
      .where(
        and(
          isNull(importWaiting.consumedAt),
          isNull(importWaiting.discardedAt),
          superAdmin ? undefined : eq(importWaiting.orgSchema, auth.orgSchema!),
        ),
      )
      .orderBy(desc(importWaiting.createdAt))
      .limit(1000);
    if (superAdmin) return rows;
    // One tree walk per organization, not one per entry.
    const anchorsByOrg = new Map<string, string[]>();
    for (const row of rows) {
      const anchors = anchorsByOrg.get(row.orgSchema) ?? [];
      anchors.push(row.anchorAccountId);
      anchorsByOrg.set(row.orgSchema, anchors);
    }
    const visibleAnchors = new Map<string, Set<string>>();
    for (const [orgSchema, anchors] of anchorsByOrg) {
      visibleAnchors.set(
        orgSchema,
        await this.relations.selfOrDescendantsAmong(
          orgSchema,
          auth.accountId,
          anchors,
        ),
      );
    }
    return rows.filter((row) =>
      visibleAnchors.get(row.orgSchema)?.has(row.anchorAccountId),
    );
  }

  /** Creates the registration link of a waiting person; an earlier open link of theirs stops working. */
  async invite(
    auth: AuthContext,
    id: string,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<{ url: string; expiresAt: Date }> {
    return this.tx.run(async (tx) => {
      const entry = await this.lockEntry(auth, id, tx);
      const recommenderId = await this.standInFor(entry, tx);

      await this.expireOpenLinks(tx, entry.id, now);

      const token = newInvitationToken();
      const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);
      const [invitation] = await tx
        .insert(invitations)
        .values({
          tokenHash: hashInvitationToken(token),
          kind: 'PARTNER',
          inviterAccountId: auth.accountId,
          recommenderAccountId: recommenderId,
          orgSchema: entry.orgSchema,
          recipientEmail: null,
          recipientPhone: entry.phone,
          locale: auth.locale as Locale,
          waitingId: entry.id,
          createdAt: now,
          expiresAt,
        })
        .returning({ id: invitations.id });
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'invitation.create',
        objectType: 'invitation',
        objectId: invitation!.id,
        subjectAccountId: recommenderId,
        after: {
          kind: 'PARTNER',
          recommenderAccountId: recommenderId,
          orgSchema: entry.orgSchema,
          waitingId: entry.id,
          expiresAt,
        },
        meta,
      });
      const base = this.config.get('APP_BASE_URL', { infer: true });
      return { url: `${base}/register/${token}`, expiresAt };
    });
  }

  /**
   * Gives a waiting person the e-mail they lacked and creates their account
   * without a password, as if the export had had it (decision 107). Nothing is
   * sent: the link to set the password goes from the list of pending accounts.
   * Returns the id of the new account.
   */
  async setEmail(
    auth: AuthContext,
    id: string,
    email: string,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<string> {
    return this.tx.run(async (tx) => {
      // The structure lock comes before the row lock, like in a registration.
      const [found] = await tx
        .select({ orgSchema: importWaiting.orgSchema })
        .from(importWaiting)
        .where(eq(importWaiting.id, id));
      if (!found) throw appError('NOT_FOUND');
      await this.relations.lockOrg(tx, found.orgSchema);
      const entry = await this.lockEntry(auth, id, tx);
      // A promotion moved the entry to another organization meanwhile.
      if (entry.orgSchema !== found.orgSchema) throw appError('NOT_FOUND');

      const standIn = await this.standInFor(entry, tx);
      const accountId = await this.imports.createAccount(
        tx,
        auth,
        entry.orgSchema,
        {
          email,
          partnerNumber: entry.partnerNumber,
          country: entry.partnerCountry,
          firstName: entry.firstName,
          lastName: entry.lastName,
          phone: entry.phone,
        },
        standIn,
      );
      await this.expireOpenLinks(tx, entry.id, now);
      await tx
        .update(importWaiting)
        .set({ consumedAt: now, consumedAccountId: accountId })
        .where(eq(importWaiting.id, entry.id));

      const recommenderId = await this.placement.placeWaitingPerson(
        tx,
        entry.orgSchema,
        accountId,
        entry,
        standIn,
        meta,
        auth.accountId,
      );
      await this.placement.applyPending(
        tx,
        entry.orgSchema,
        {
          id: accountId,
          number: entry.partnerNumber,
          country: entry.partnerCountry,
        },
        meta,
        auth.accountId,
      );
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'account.import',
        objectType: 'account',
        objectId: accountId,
        subjectAccountId: accountId,
        after: {
          orgSchema: entry.orgSchema,
          role: 'GENERAL',
          state: 'PENDING_ACTIVATION',
          recommenderId,
          invitedById: auth.accountId,
          waitingId: entry.id,
        },
        meta,
      });
      return accountId;
    });
  }

  /** The sponsor a waiting person stands under until the automaton places them. */
  private async standInFor(entry: ImportWaitingRow, tx: Tx): Promise<string> {
    const { partners } = orgTables(entry.orgSchema);
    const [fallback] = await tx
      .select({ removedAt: partners.removedAt })
      .from(partners)
      .where(eq(partners.accountId, entry.fallbackRecommenderId));
    // The stand-in sponsor left the structure since: the anchor takes over.
    return fallback && !fallback.removedAt
      ? entry.fallbackRecommenderId
      : entry.anchorAccountId;
  }

  /** Removes an entry from the waiting room; its link, if any, stops working. */
  async discard(
    auth: AuthContext,
    id: string,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<boolean> {
    await this.tx.run(async (tx) => {
      const entry = await this.lockEntry(auth, id, tx);
      await this.expireOpenLinks(tx, entry.id, now);
      await tx
        .update(importWaiting)
        .set({ discardedAt: now })
        .where(eq(importWaiting.id, entry.id));
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'import.waiting.discard',
        objectType: 'import_waiting',
        objectId: entry.id,
        subjectAccountId: entry.anchorAccountId,
        before: {
          partnerNumber: entry.partnerNumber,
          partnerCountry: entry.partnerCountry,
        },
        meta,
      });
    });
    return true;
  }

  /** The open entry, locked; one outside the caller's reach looks like one that does not exist. */
  private async lockEntry(
    auth: AuthContext,
    id: string,
    tx: Tx,
  ): Promise<ImportWaitingRow> {
    const [entry] = await tx
      .select()
      .from(importWaiting)
      .where(eq(importWaiting.id, id))
      .for('update');
    if (!entry || entry.consumedAt || entry.discardedAt) {
      throw appError('NOT_FOUND');
    }
    const anchor = await this.relations.inviteRecommenderFacts(
      auth,
      entry.anchorAccountId,
      tx,
    );
    const superAdmin = auth.actor.role === 'SUPER_ADMINISTRATOR';
    if (!anchor || (!superAdmin && !anchor.facts.actorIsAncestorOrSelf)) {
      throw appError('NOT_FOUND');
    }
    assertAllowed(
      can(auth.actor, {
        action: 'MANAGE_IMPORT_WAITING',
        anchor: anchor.facts,
      }),
    );
    return entry;
  }

  private async expireOpenLinks(tx: Tx, waitingId: string, now: Date) {
    await tx
      .update(invitations)
      .set({ expiresAt: now })
      .where(
        and(
          eq(invitations.waitingId, waitingId),
          isNull(invitations.consumedAt),
          gt(invitations.expiresAt, now),
        ),
      );
  }
}
