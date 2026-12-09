import { sql } from 'drizzle-orm';
import {
  check,
  index,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { accounts, orgSchemas } from './accounts.js';
import { appSchema } from './app.schema.js';

// People of an Amway export whose row has a problem with the e-mail (missing,
// invalid, or already used by another account; decision 101). They get no
// account: the upline invites them with a link and they register with an
// e-mail of their own. The table lives in the main schema because it has to
// exist before the account does; `org_schema` gives the scope.
export const importWaiting = appSchema.table(
  'import_waiting',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgSchema: text('org_schema')
      .notNull()
      .references(() => orgSchemas.name),
    // The account the import was made for, and who ran it.
    anchorAccountId: uuid('anchor_account_id')
      .notNull()
      .references(() => accounts.id),
    importedBy: uuid('imported_by')
      .notNull()
      .references(() => accounts.id),
    partnerNumber: text('partner_number').notNull(),
    partnerCountry: text('partner_country').notNull(),
    firstName: text('first_name'),
    lastName: text('last_name'),
    phone: text('phone'),
    // 'email_missing' | 'email_taken'
    reason: text('reason').notNull(),
    // The nearest account that exists: where the person goes first.
    fallbackRecommenderId: uuid('fallback_recommender_id')
      .notNull()
      .references(() => accounts.id),
    // The sponsor named in the file; the person is moved under them when
    // that account exists (the automaton of decision 101).
    wantedSponsorNumber: text('wanted_sponsor_number'),
    wantedSponsorCountry: text('wanted_sponsor_country'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Set in the transaction that registers the person, or when discarded.
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    consumedAccountId: uuid('consumed_account_id').references(
      () => accounts.id,
    ),
    discardedAt: timestamp('discarded_at', { withTimezone: true }),
  },
  (t) => [
    index('import_waiting_org_idx').on(t.orgSchema, t.createdAt),
    // One open entry per number.
    uniqueIndex('import_waiting_open_number_key')
      .on(t.partnerCountry, t.partnerNumber)
      .where(sql`${t.consumedAt} is null and ${t.discardedAt} is null`),
    check(
      'import_waiting_reason',
      sql`${t.reason} in ('email_missing', 'email_taken')`,
    ),
    check(
      'import_waiting_single_end',
      sql`${t.consumedAt} is null or ${t.discardedAt} is null`,
    ),
  ],
);

// An account that stands under a stand-in sponsor and has to be moved under
// the person it really belongs to, once that person has an account (decision
// 101). Matched by number and country, because the sponsor has no account yet.
export const pendingPlacements = appSchema.table(
  'pending_placements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgSchema: text('org_schema')
      .notNull()
      .references(() => orgSchemas.name),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id),
    wantedSponsorNumber: text('wanted_sponsor_number').notNull(),
    // Null when the file does not say which country the sponsor is from.
    wantedSponsorCountry: text('wanted_sponsor_country'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('pending_placements_account_key').on(t.accountId),
    index('pending_placements_sponsor_idx').on(
      t.orgSchema,
      t.wantedSponsorCountry,
      t.wantedSponsorNumber,
    ),
  ],
);

export type ImportWaitingRow = typeof importWaiting.$inferSelect;
export type PendingPlacementRow = typeof pendingPlacements.$inferSelect;
