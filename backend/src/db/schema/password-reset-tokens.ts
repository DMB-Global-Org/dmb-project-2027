import { index, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { accounts } from './accounts.js';
import { appSchema } from './app.schema.js';

// Links of "I forgot my password" (decision 125). Only a hash of the token is
// stored; a link works once, for an hour, and a newer one replaces it.
export const passwordResetTokens = appSchema.table(
  'password_reset_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [
    unique('password_reset_tokens_token_hash_key').on(t.tokenHash),
    index('password_reset_tokens_account_created_idx').on(
      t.accountId,
      t.createdAt,
    ),
  ],
);
