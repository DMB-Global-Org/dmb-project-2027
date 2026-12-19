import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { appSchema } from './app.schema.js';

// Six-digit codes that prove an e-mail address while a password is being set
// (decision 116). The code belongs to a link (a setup or registration token,
// stored as its hash) and to the address typed on that page. Only an HMAC of
// the code is stored. A new code replaces the previous one of the same link.
export const emailVerificationCodes = appSchema.table(
  'email_verification_codes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // `SETUP` (account setup link) or `REGISTER` (registration link).
    purpose: text('purpose').notNull(),
    tokenHash: text('token_hash').notNull(),
    email: text('email').notNull(),
    codeHash: text('code_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    // 10 minutes after creation.
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    // Wrong codes entered so far; the code dies at the limit.
    failedAttempts: integer('failed_attempts').notNull().default(0),
    // Set when the right code was entered.
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    // Set in the transaction that saves the password; then it cannot be used again.
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    // Set when a newer code replaced this one.
    replacedAt: timestamp('replaced_at', { withTimezone: true }),
  },
  (t) => [
    index('email_verification_codes_token_created_idx').on(
      t.tokenHash,
      t.createdAt,
    ),
    check(
      'email_verification_codes_purpose',
      sql`${t.purpose} in ('SETUP', 'REGISTER')`,
    ),
  ],
);

export type EmailVerificationCodeRow =
  typeof emailVerificationCodes.$inferSelect;
