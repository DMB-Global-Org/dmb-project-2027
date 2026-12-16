import { Injectable } from '@nestjs/common';
import { and, eq, isNull, or } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../auth/auth.types.js';
import { orgTables } from '../db/org/org-tables.js';
import {
  accounts,
  pendingPlacements,
  type ImportWaitingRow,
} from '../db/schema/index.js';
import type { Tx } from '../db/tx-runner.js';
import { RelationLoader } from './relation-loader.js';

/**
 * The automaton of decision 101: puts people where the Amway export says they
 * belong once the sponsor they wait for has an account. It runs inside the
 * transaction of a registration, which already holds the organization's
 * structure lock. Nobody is notified, like for the import itself.
 */
@Injectable()
export class PlacementService {
  constructor(
    private readonly audit: AuditService,
    private readonly relations: RelationLoader,
  ) {}

  /**
   * A person from the waiting room has just registered under the stand-in
   * sponsor of the link. Moves them under the sponsor the file names, if that
   * account exists; otherwise they wait for it like their own people did.
   * Returns the sponsor they end up under.
   */
  async placeWaitingPerson(
    tx: Tx,
    orgSchema: string,
    accountId: string,
    entry: ImportWaitingRow,
    standIn: string,
    meta: RequestMeta,
    /** Who caused the placement, for the log; by default the person themselves. */
    actorId = accountId,
  ): Promise<string> {
    if (!entry.wantedSponsorNumber) return standIn;
    const sponsorId = await this.accountWithNumber(
      tx,
      orgSchema,
      entry.wantedSponsorNumber,
      entry.wantedSponsorCountry,
    );
    if (!sponsorId || sponsorId === accountId) {
      await tx.insert(pendingPlacements).values({
        orgSchema,
        accountId,
        wantedSponsorNumber: entry.wantedSponsorNumber,
        wantedSponsorCountry: entry.wantedSponsorCountry,
      });
      return standIn;
    }
    // A brand-new account has no downline: it cannot close a cycle.
    await this.move(tx, orgSchema, accountId, standIn, sponsorId, meta, actorId);
    return sponsorId;
  }

  /**
   * An account with a Partner number has just been created: everybody who
   * waited for it is moved under it.
   */
  async applyPending(
    tx: Tx,
    orgSchema: string,
    account: { id: string; number: string; country: string },
    meta: RequestMeta,
    /** Who caused the moves, for the log; by default each moved person. */
    actorId?: string,
  ): Promise<number> {
    const waiting = await tx
      .select()
      .from(pendingPlacements)
      .where(
        and(
          eq(pendingPlacements.orgSchema, orgSchema),
          eq(pendingPlacements.wantedSponsorNumber, account.number),
          or(
            isNull(pendingPlacements.wantedSponsorCountry),
            eq(pendingPlacements.wantedSponsorCountry, account.country),
          ),
        ),
      );
    if (waiting.length === 0) return 0;

    const { partners } = orgTables(orgSchema);
    let moved = 0;
    for (const placement of waiting) {
      const [partner] = await tx
        .select({
          recommenderId: partners.recommenderId,
          removedAt: partners.removedAt,
        })
        .from(partners)
        .where(eq(partners.accountId, placement.accountId));
      // The pending entry is used up in every case: it is not tried again.
      await tx
        .delete(pendingPlacements)
        .where(eq(pendingPlacements.id, placement.id));
      if (!partner || partner.removedAt || !partner.recommenderId) continue;
      // Somebody rearranged the tree meanwhile so that the new account sits
      // below the person: moving them under it would make a cycle.
      if (
        await this.relations.isSelfOrAncestor(
          orgSchema,
          placement.accountId,
          account.id,
          tx,
        )
      ) {
        continue;
      }
      await this.move(
        tx,
        orgSchema,
        placement.accountId,
        partner.recommenderId,
        account.id,
        meta,
        actorId ?? placement.accountId,
      );
      moved++;
    }
    return moved;
  }

  private async move(
    tx: Tx,
    orgSchema: string,
    accountId: string,
    from: string,
    to: string,
    meta: RequestMeta,
    actorId: string,
  ): Promise<void> {
    if (from === to) return;
    const { partners } = orgTables(orgSchema);
    await tx
      .update(partners)
      .set({ recommenderId: to })
      .where(eq(partners.accountId, accountId));
    await this.audit.record(tx, {
      actorAccountId: actorId,
      action: 'account.recommender.auto',
      objectType: 'account',
      objectId: accountId,
      subjectAccountId: accountId,
      before: { recommenderId: from },
      after: { recommenderId: to, reason: 'import_placement' },
      meta,
    });
  }

  /** The account of the organization with this Partner number, if it can be a sponsor. */
  private async accountWithNumber(
    tx: Tx,
    orgSchema: string,
    number: string,
    country: string | null,
  ): Promise<string | null> {
    const { partners } = orgTables(orgSchema);
    const [row] = await tx
      .select({ id: accounts.id })
      .from(accounts)
      .innerJoin(partners, eq(partners.accountId, accounts.id))
      .where(
        and(
          eq(accounts.orgSchema, orgSchema),
          eq(accounts.partnerNumber, number),
          country ? eq(accounts.partnerCountry, country) : undefined,
          isNull(partners.removedAt),
        ),
      );
    return row?.id ?? null;
  }
}
