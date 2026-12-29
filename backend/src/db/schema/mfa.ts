import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { accounts } from './accounts.js';
import { appSchema } from './app.schema.js';

// Two-factor authentication (decision 124). Only hashes of tokens and codes are
// stored. All tables hang off the account directory in the main schema, so a
// promotion to Platinum does not move them.

const accountId = () =>
  uuid('account_id')
    .notNull()
    .references(() => accounts.id, { onDelete: 'cascade' });
const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

/** A pending second step: signing in, turning 2FA on, or changing it. */
export const mfaChallenges = appSchema.table(
  'mfa_challenges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tokenHash: text('token_hash').notNull(),
    accountId: accountId(),
    purpose: text('purpose').notNull(),
    // The e-mailed code; null when none could be sent (hourly limit).
    codeHash: text('code_hash'),
    codeSentAt: timestamp('code_sent_at', { withTimezone: true }),
    codeExpiresAt: timestamp('code_expires_at', { withTimezone: true }),
    codesSent: integer('codes_sent').notNull().default(0),
    // Wrong entries against the current code.
    failedAttempts: integer('failed_attempts').notNull().default(0),
    createdAt: createdAt(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
  },
  (t) => [
    unique('mfa_challenges_token_hash_key').on(t.tokenHash),
    index('mfa_challenges_account_created_idx').on(t.accountId, t.createdAt),
    check(
      'mfa_challenges_purpose',
      sql`${t.purpose} in ('LOGIN', 'ENABLE', 'MANAGE')`,
    ),
  ],
);

/** Wrong second-factor entries, for the per-account limit. */
export const mfaFailures = appSchema.table(
  'mfa_failures',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: accountId(),
    createdAt: createdAt(),
  },
  (t) => [
    index('mfa_failures_account_created_idx').on(t.accountId, t.createdAt),
  ],
);

export const mfaRecoveryCodes = appSchema.table(
  'mfa_recovery_codes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: accountId(),
    codeHash: text('code_hash').notNull(),
    createdAt: createdAt(),
    usedAt: timestamp('used_at', { withTimezone: true }),
  },
  (t) => [index('mfa_recovery_codes_account_idx').on(t.accountId)],
);

/** A browser that skips the second step for a while ("trust this device"). */
export const trustedDevices = appSchema.table(
  'trusted_devices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tokenHash: text('token_hash').notNull(),
    accountId: accountId(),
    createdAt: createdAt(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    ip: text('ip'),
    userAgent: text('user_agent'),
  },
  (t) => [
    unique('trusted_devices_token_hash_key').on(t.tokenHash),
    index('trusted_devices_account_idx').on(t.accountId),
  ],
);
