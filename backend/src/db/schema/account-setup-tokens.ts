import { sql } from 'drizzle-orm';
import {
  check,
  index,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { accounts } from './accounts.js';
import { appSchema } from './app.schema.js';

// Links that let the holder of an imported account set a password (decision
// 96). Only a hash of the token is stored, like for invitations and sessions.
// Sending a new link revokes the previous one of the same account.
export const accountSetupTokens = appSchema.table(
  'account_setup_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id),
    tokenHash: text('token_hash').notNull(),
    createdByAccountId: uuid('created_by_account_id')
      .notNull()
      .references(() => accounts.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    // 7 days after creation (decision 96).
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    // Set in the transaction that saves the password; then the link is dead.
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    // Set when a newer link was sent to the same account.
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [
    unique('account_setup_tokens_token_hash_key').on(t.tokenHash),
    index('account_setup_tokens_account_created_idx').on(
      t.accountId,
      t.createdAt,
    ),
    check(
      'account_setup_tokens_single_end',
      sql`${t.consumedAt} is null or ${t.revokedAt} is null`,
    ),
  ],
);

export type AccountSetupTokenRow = typeof accountSetupTokens.$inferSelect;
