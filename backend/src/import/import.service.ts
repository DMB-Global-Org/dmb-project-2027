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
import {
  accounts,
  importWaiting,
  pendingPlacements,
} from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import { OrgSchemaService } from '../org/org-schema.service.js';
import { RelationLoader } from '../structure/relation-loader.js';
import { parseAmwayExport, type AmwayRow } from './amway-csv.js';

/** Why a row of the export is not imported. */
export type SkipReason =
  | 'invalid_partner_number'
  | 'unknown_country'
  | 'country_not_allowed'
  | 'anchor_itself'
  | 'partner_number_taken'
  | 'duplicate_in_file';

/**
 * Why a person goes to the waiting room instead of getting an account
 * (decision 101): the e-mail is missing or invalid, or an account has it.
 */
export type WaitingReason = 'email_missing' | 'email_taken';

/** Where a new account goes: under a person of the same file, an existing account, or the anchor. */
export type Placement = 'FILE' | 'EXISTING' | 'ANCHOR';

export interface PlannedRow {
  row: AmwayRow;
  skip: SkipReason | null;
  placement: Placement | null;
  /** Set when the person goes to the waiting room (then `skip` is null and no account is created). */
  waiting: WaitingReason | null;
  /**
   * Partner number of the nearest person above in the file, rows of countries
   * that are not imported left out (decision 109).
   */
  sponsorNumber: string | null;
  /** Partner number of the sponsor the account goes under (FILE) or its account (EXISTING, ANCHOR). */
  recommenderNumber: string | null;
  recommenderId: string | null;
  /**
   * The waiting-room person this one really belongs under: stands under a
   * stand-in sponsor until that person registers (decision 101).
   */
  wantedNumber: string | null;
  wantedCountry: string | null;
}

export interface ImportPlan {
  orgSchema: string;
  anchorId: string;
  /** Rows to create come parents first, then the waiting room; skipped rows keep the file order after them. */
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
  ): Promise<ImportPlan & { created: number; waiting: number }> {
    const rows = parseAmwayExport(csv);
    return this.tx.run(async (tx) => {
      const anchorOrg = await this.anchorOrg(anchorId, tx);
      await this.relations.lockOrg(tx, anchorOrg);
      const plan = await this.plan(auth, rows, anchorId, tx);
      const idByNumber = new Map<string, string>();
      let created = 0;

      for (const planned of plan.rows) {
        if (planned.skip || planned.waiting) continue;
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
        if (planned.wantedNumber) {
          // Stands under a stand-in sponsor until the person it belongs
          // under has an account (decision 101).
          await tx.insert(pendingPlacements).values({
            orgSchema: plan.orgSchema,
            accountId: id,
            wantedSponsorNumber: planned.wantedNumber,
            wantedSponsorCountry: planned.wantedCountry,
          });
        }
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

      // The waiting room: people whose e-mail cannot be used (decision 101).
      let waiting = 0;
      for (const planned of plan.rows) {
        if (!planned.waiting) continue;
        const { row } = planned;
        const fallbackRecommenderId =
          planned.placement === 'FILE'
            ? idByNumber.get(planned.recommenderNumber!)!
            : planned.recommenderId!;
        const [entry] = await tx
          .insert(importWaiting)
          .values({
            orgSchema: plan.orgSchema,
            anchorAccountId: anchorId,
            importedBy: auth.accountId,
            partnerNumber: row.partnerNumber!,
            partnerCountry: row.country!,
            firstName: row.firstName,
            lastName: row.lastName,
            phone: row.phone,
            reason: planned.waiting,
            fallbackRecommenderId,
            wantedSponsorNumber: planned.sponsorNumber,
            wantedSponsorCountry: null,
          })
          .returning({ id: importWaiting.id });
        waiting++;
        await this.audit.record(tx, {
          actorAccountId: auth.accountId,
          action: 'import.waiting.add',
          objectType: 'import_waiting',
          objectId: entry!.id,
          subjectAccountId: anchorId,
          after: {
            partnerNumber: row.partnerNumber,
            partnerCountry: row.country,
            reason: planned.waiting,
            fallbackRecommenderId,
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
          waiting,
          skipped: plan.rows.length - created - waiting,
          // Counts only, no personal data (decision 100).
          skippedByReason: skippedByReason(plan.rows),
        },
        meta,
      });
      return { ...plan, created, waiting };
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
        : skipReason(row, allowed, taken, seenNumbers);
      const waiting = skip ? null : waitingReason(row, taken, seenEmails);
      if (!skip) {
        seenNumbers.add(row.partnerNumber!);
        if (!waiting) seenEmails.add(row.email!);
      }
      return {
        row,
        skip,
        waiting,
        placement: null,
        sponsorNumber: null,
        recommenderNumber: null,
        recommenderId: null,
        wantedNumber: null,
        wantedCountry: null,
      };
    });

    // Under whom: a person of the file who is also created, else an existing
    // account in the organization within reach, else the anchor.
    const creating = new Map(
      planned
        .filter((p) => !p.skip && !p.waiting)
        .map((p) => [p.row.partnerNumber!, p]),
    );
    const waitingByNumber = new Map(
      planned
        .filter((p) => !p.skip && p.waiting)
        .map((p) => [p.row.partnerNumber!, p]),
    );
    const existing = await this.existingSponsors(
      auth,
      orgSchema,
      planned,
      executor,
    );
    for (const p of planned) {
      if (p.skip) continue;
      // Walk up the file (decision 109): the person stands under the nearest
      // one above that has (or gets) an account, and is moved under the first
      // waiting one when that person registers (decision 101).
      const { candidates, top } = uplineOf(p, planned);
      p.sponsorNumber = candidates[0] ?? top;
      let wanted: PlannedRow | null = null;
      p.placement = 'ANCHOR';
      p.recommenderId = anchorId;
      for (const sponsor of top ? [...candidates, top] : candidates) {
        const waitingSponsor = waitingByNumber.get(sponsor);
        if (waitingSponsor) {
          wanted ??= waitingSponsor;
          continue;
        }
        if (creating.has(sponsor) && sponsor !== p.row.partnerNumber) {
          p.placement = 'FILE';
          p.recommenderNumber = sponsor;
          p.recommenderId = null;
          break;
        }
        const id = existing.get(sponsor);
        if (id) {
          p.placement = 'EXISTING';
          p.recommenderNumber = sponsor;
          p.recommenderId = id;
          break;
        }
      }
      if (wanted && !p.waiting) {
        p.wantedNumber = wanted.row.partnerNumber;
        p.wantedCountry = wanted.row.country;
      }
    }

    // Parents first. Whatever is left after the last pass sits in a cycle of
    // the file (not possible in a real export) and goes under the anchor.
    const ordered: PlannedRow[] = [];
    const placed = new Set<string>();
    let pending = planned.filter((p) => !p.skip && !p.waiting);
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
    ordered.push(...planned.filter((p) => p.waiting));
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
    // People already waiting from an earlier import keep their number reserved.
    const waiting = numbers.length
      ? await executor
          .select({ number: importWaiting.partnerNumber })
          .from(importWaiting)
          .where(
            and(
              inArray(importWaiting.partnerNumber, numbers),
              isNull(importWaiting.consumedAt),
              isNull(importWaiting.discardedAt),
            ),
          )
      : [];
    return {
      numbers: new Set([
        ...found.flatMap((f) => (f.number ? [f.number] : [])),
        ...waiting.map((w) => w.number),
      ]),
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

  /** An account without a password, as the import creates it; also used for a waiting person given an e-mail. */
  async createAccount(
    tx: Tx,
    auth: AuthContext,
    orgSchema: string,
    row: Pick<
      AmwayRow,
      'email' | 'partnerNumber' | 'country' | 'firstName' | 'lastName' | 'phone'
    >,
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

/**
 * The partner numbers above a row, nearest first, and `top`: the sponsor of the
 * first row, who is not a row of the file. Rows with a bad number or a country
 * that is not imported are passed over: their data means nothing to us.
 */
function uplineOf(p: PlannedRow, planned: PlannedRow[]) {
  const ignored = (row: PlannedRow) =>
    row.skip === 'invalid_partner_number' ||
    row.skip === 'unknown_country' ||
    row.skip === 'country_not_allowed';
  const candidates: string[] = [];
  let current = p;
  while (current.row.parent !== null) {
    current = planned[current.row.parent]!;
    if (!ignored(current)) candidates.push(current.row.partnerNumber!);
  }
  return {
    candidates,
    top: ignored(current) ? null : current.row.sponsorNumber,
  };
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
): SkipReason | null {
  if (!row.partnerNumber) return 'invalid_partner_number';
  if (!row.country) return 'unknown_country';
  // Only numbers of the organization's SLOS/CLOS group (decision 92).
  if (!allowed.includes(row.country)) return 'country_not_allowed';
  if (taken.numbers.has(row.partnerNumber)) return 'partner_number_taken';
  if (seenNumbers.has(row.partnerNumber)) return 'duplicate_in_file';
  return null;
}

/**
 * A row with a good number but no usable e-mail goes to the waiting room
 * (decision 101): the e-mail is the login and stays unique in the application.
 */
function waitingReason(
  row: AmwayRow,
  taken: { numbers: Set<string>; emails: Set<string> },
  seenEmails: Set<string>,
): WaitingReason | null {
  if (!row.email) return 'email_missing';
  if (taken.emails.has(row.email) || seenEmails.has(row.email)) {
    return 'email_taken';
  }
  return null;
}
