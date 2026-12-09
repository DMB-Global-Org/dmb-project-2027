import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, or } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext, RequestMeta } from '../auth/auth.types.js';
import { can } from '../authz/can.js';
import { appError } from '../common/graphql-error.js';
import { DB, type Database } from '../db/database.tokens.js';
import { orgTables } from '../db/org/org-tables.js';
import {
  pgConstraintName,
  pgErrorCode,
  PG_UNIQUE_VIOLATION,
} from '../db/pg-error.js';
import { accounts } from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import { OrgSchemaService } from '../org/org-schema.service.js';
import { RelationLoader } from '../structure/relation-loader.js';
import { parseAmwayExport, type AmwayRow } from './amway-csv.js';

/** Why a row of the export is not imported. */
export type SkipReason =
  | 'invalid_partner_number'
  | 'invalid_email'
  | 'unknown_country'
  | 'country_not_allowed'
  | 'anchor_itself'
  | 'partner_number_taken'
  | 'email_taken'
  | 'duplicate_in_file';

/** Where a new account goes: under a person of the same file, an existing account, or the anchor. */
export type Placement = 'FILE' | 'EXISTING' | 'ANCHOR';

export interface PlannedRow {
  row: AmwayRow;
  skip: SkipReason | null;
  placement: Placement | null;
  /** Partner number of the sponsor the account goes under (FILE) or its account (EXISTING, ANCHOR). */
  recommenderNumber: string | null;
  recommenderId: string | null;
}

export interface ImportPlan {
  orgSchema: string;
  anchorId: string;
  /** Rows to create come parents first; skipped rows keep the file order after them. */
  rows: PlannedRow[];
}

/**
 * Import of an Amway structure export (decision 96). The preview and the
 * import compute the same plan; the import does it again inside the
 * transaction, under the organization's structure lock, and saves only the
 * rows to create. New accounts have no password: the holder sets one from the
 * link the sponsor sends (AccountsService.sendSetupLinks).
 */
@Injectable()
export class ImportService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tx: TxRunner,
    private readonly relations: RelationLoader,
    private readonly orgs: OrgSchemaService,
    private readonly audit: AuditService,
  ) {}

  preview(auth: AuthContext, csv: string, anchorId: string) {
    const rows = parseAmwayExport(csv);
    return this.plan(auth, rows, anchorId, this.db);
  }

  async run(
    auth: AuthContext,
    csv: string,
    anchorId: string,
    meta: RequestMeta,
  ): Promise<ImportPlan & { created: number }> {
    const rows = parseAmwayExport(csv);
    return this.tx.run(async (tx) => {
      const anchorOrg = await this.anchorOrg(anchorId, tx);
      await this.relations.lockOrg(tx, anchorOrg);
      const plan = await this.plan(auth, rows, anchorId, tx);
      const idByNumber = new Map<string, string>();
      let created = 0;

      for (const planned of plan.rows) {
        if (planned.skip) continue;
        const { row } = planned;
        const recommenderId =
          planned.placement === 'FILE'
            ? idByNumber.get(planned.recommenderNumber!)!
            : planned.recommenderId!;
        const id = await this.createAccount(
          tx,
          auth,
          plan.orgSchema,
          row,
          recommenderId,
        );
        idByNumber.set(row.partnerNumber!, id);
        planned.recommenderId = recommenderId;
        created++;
        await this.audit.record(tx, {
          actorAccountId: auth.accountId,
          action: 'account.import',
          objectType: 'account',
          objectId: id,
          subjectAccountId: id,
          after: {
            orgSchema: plan.orgSchema,
            role: 'GENERAL',
            state: 'PENDING_ACTIVATION',
            recommenderId,
            invitedById: auth.accountId,
            placement: planned.placement,
          },
          meta,
        });
      }

      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'structure.import',
        objectType: 'org_schema',
        objectId: plan.orgSchema,
        subjectAccountId: anchorId,
        after: {
          anchorId,
          rows: plan.rows.length,
          created,
          skipped: plan.rows.length - created,
          // Counts only, no personal data (decision 100).
          skippedByReason: skippedByReason(plan.rows),
        },
        meta,
      });
      return { ...plan, created };
    });
  }

  private async plan(
    auth: AuthContext,
    rows: AmwayRow[],
    anchorId: string,
    executor: Database | Tx,
  ): Promise<ImportPlan> {
    const anchor = await this.relations.inviteRecommenderFacts(
      auth,
      anchorId,
      executor,
    );
    const superAdmin = auth.actor.role === 'SUPER_ADMINISTRATOR';
    // An account outside the caller's reach looks like one that does not exist.
    if (!anchor || (!superAdmin && !anchor.facts.actorIsAncestorOrSelf)) {
      throw appError('NOT_FOUND');
    }
    const decision = can(auth.actor, {
      action: 'IMPORT_STRUCTURE',
      anchor: anchor.facts,
    });
    if (!decision.allowed)
      throw appError('FORBIDDEN', { reason: decision.reason });

    const { orgSchema } = anchor;
    const allowed = await this.orgs.countryGroup(orgSchema, executor);
    const [anchorAccount] = await executor
      .select({
        number: accounts.partnerNumber,
        country: accounts.partnerCountry,
      })
      .from(accounts)
      .where(eq(accounts.id, anchorId));
    const taken = await this.takenOf(rows, executor);

    // Which rows become accounts.
    const seenNumbers = new Set<string>();
    const seenEmails = new Set<string>();
    const planned: PlannedRow[] = rows.map((row, index) => {
      // The export starts with the person it was made for. When that is the
      // person we import for (decision 99), only their downline is handled.
      const isAnchor =
        index === 0 &&
        !!anchorAccount?.number &&
        row.partnerNumber === anchorAccount.number &&
        row.country === anchorAccount.country;
      const skip = isAnchor
        ? 'anchor_itself'
        : skipReason(row, allowed, taken, seenNumbers, seenEmails);
      if (!skip) {
        seenNumbers.add(row.partnerNumber!);
        seenEmails.add(row.email!);
      }
      return {
        row,
        skip,
        placement: null,
        recommenderNumber: null,
        recommenderId: null,
      };
    });

    // Under whom: a person of the file who is also created, else an existing
    // account in the organization within reach, else the anchor.
    const creating = new Map(
      planned.filter((p) => !p.skip).map((p) => [p.row.partnerNumber!, p]),
    );
    const existing = await this.existingSponsors(
      auth,
      orgSchema,
      planned,
      executor,
    );
    for (const p of planned) {
      if (p.skip) continue;
      const sponsor = p.row.sponsorNumber;
      if (sponsor && creating.has(sponsor) && sponsor !== p.row.partnerNumber) {
        p.placement = 'FILE';
        p.recommenderNumber = sponsor;
      } else if (sponsor && existing.has(sponsor)) {
        p.placement = 'EXISTING';
        p.recommenderNumber = sponsor;
        p.recommenderId = existing.get(sponsor)!;
      } else {
        p.placement = 'ANCHOR';
        p.recommenderId = anchorId;
      }
    }

    // Parents first. Whatever is left after the last pass sits in a cycle of
    // the file (not possible in a real export) and goes under the anchor.
    const ordered: PlannedRow[] = [];
    const placed = new Set<string>();
    let pending = planned.filter((p) => !p.skip);
    while (pending.length > 0) {
      const ready = pending.filter(
        (p) => p.placement !== 'FILE' || placed.has(p.recommenderNumber!),
      );
      if (ready.length === 0) {
        for (const p of pending) {
          p.placement = 'ANCHOR';
          p.recommenderNumber = null;
          p.recommenderId = anchorId;
        }
        continue;
      }
      for (const p of ready) {
        ordered.push(p);
        placed.add(p.row.partnerNumber!);
      }
      pending = pending.filter((p) => !ready.includes(p));
    }
    ordered.push(...planned.filter((p) => p.skip));
    return { orgSchema, anchorId, rows: ordered };
  }

  /** Numbers and e-mails of the file that already belong to an account (anywhere). */
  private async takenOf(rows: AmwayRow[], executor: Database | Tx) {
    const numbers = rows.flatMap((r) =>
      r.partnerNumber ? [r.partnerNumber] : [],
    );
    const emails = rows.flatMap((r) => (r.email ? [r.email] : []));
    const found =
      numbers.length + emails.length === 0
        ? []
        : await executor
            .select({ number: accounts.partnerNumber, email: accounts.email })
            .from(accounts)
            .where(
              or(
                numbers.length
                  ? inArray(accounts.partnerNumber, numbers)
                  : undefined,
                emails.length ? inArray(accounts.email, emails) : undefined,
              ),
            );
    return {
      numbers: new Set(found.flatMap((f) => (f.number ? [f.number] : []))),
      emails: new Set(found.map((f) => f.email)),
    };
  }

  /** Sponsor numbers of the file that name an account the caller may place people under. */
  private async existingSponsors(
    auth: AuthContext,
    orgSchema: string,
    planned: PlannedRow[],
    executor: Database | Tx,
  ): Promise<Map<string, string>> {
    const numbers = [
      ...new Set(
        planned.flatMap((p) =>
          !p.skip && p.row.sponsorNumber ? [p.row.sponsorNumber] : [],
        ),
      ),
    ];
    const result = new Map<string, string>();
    if (numbers.length === 0) return result;
    const { partners } = orgTables(orgSchema);
    const found = await executor
      .select({ id: accounts.id, number: accounts.partnerNumber })
      .from(accounts)
      .innerJoin(partners, eq(partners.accountId, accounts.id))
      .where(
        and(
          eq(accounts.orgSchema, orgSchema),
          inArray(accounts.partnerNumber, numbers),
          isNull(partners.removedAt),
        ),
      );
    for (const { id, number } of found) {
      const inReach =
        auth.actor.role === 'SUPER_ADMINISTRATOR' ||
        (auth.orgSchema === orgSchema &&
          (await this.relations.isSelfOrAncestor(
            orgSchema,
            auth.accountId,
            id,
            executor,
          )));
      if (inReach && number) result.set(number, id);
    }
    return result;
  }

  private async anchorOrg(anchorId: string, tx: Tx): Promise<string> {
    const [row] = await tx
      .select({ orgSchema: accounts.orgSchema })
      .from(accounts)
      .where(eq(accounts.id, anchorId));
    if (!row?.orgSchema) throw appError('NOT_FOUND');
    return row.orgSchema;
  }

  private async createAccount(
    tx: Tx,
    auth: AuthContext,
    orgSchema: string,
    row: AmwayRow,
    recommenderId: string,
  ): Promise<string> {
    let account: { id: string } | undefined;
    try {
      [account] = await tx
        .insert(accounts)
        .values({
          email: row.email!,
          // Set by the holder from the link sent later (decision 96).
          passwordHash: null,
          orgSchema,
          locale: auth.locale,
          partnerNumber: row.partnerNumber!,
          partnerCountry: row.country!,
        })
        .returning({ id: accounts.id });
    } catch (error) {
      // Taken meanwhile by somebody outside this organization's lock.
      if (pgErrorCode(error) === PG_UNIQUE_VIOLATION) {
        const constraint = pgConstraintName(error);
        if (constraint === 'accounts_email_key') throw appError('EMAIL_TAKEN');
        if (constraint === 'accounts_partner_number_key') {
          throw appError('PARTNER_NUMBER_TAKEN');
        }
      }
      throw error;
    }
    const id = account!.id;
    const { partners, roleHistory } = orgTables(orgSchema);
    await tx.insert(partners).values({
      accountId: id,
      role: 'GENERAL',
      state: 'PENDING_ACTIVATION',
      recommenderId,
      invitedById: auth.accountId,
      firstName: row.firstName,
      lastName: row.lastName,
      phone: row.phone,
    });
    await tx.insert(roleHistory).values({
      accountId: id,
      role: 'GENERAL',
      changedBy: auth.accountId,
    });
    return id;
  }
}

/** How many rows were skipped for each reason. */
function skippedByReason(rows: PlannedRow[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { skip } of rows) {
    if (skip) counts[skip] = (counts[skip] ?? 0) + 1;
  }
  return counts;
}

function skipReason(
  row: AmwayRow,
  allowed: string[],
  taken: { numbers: Set<string>; emails: Set<string> },
  seenNumbers: Set<string>,
  seenEmails: Set<string>,
): SkipReason | null {
  if (!row.partnerNumber) return 'invalid_partner_number';
  if (!row.email) return 'invalid_email';
  if (!row.country) return 'unknown_country';
  // Only numbers of the organization's SLOS/CLOS group (decision 92).
  if (!allowed.includes(row.country)) return 'country_not_allowed';
  if (taken.numbers.has(row.partnerNumber)) return 'partner_number_taken';
  if (taken.emails.has(row.email)) return 'email_taken';
  if (seenNumbers.has(row.partnerNumber) || seenEmails.has(row.email)) {
    return 'duplicate_in_file';
  }
  return null;
}
