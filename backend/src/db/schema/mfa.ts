import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  customType,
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

const bytea = customType<{ data: Uint8Array<ArrayBuffer>; driverData: Buffer }>({
  dataType: () => 'bytea',
  toDriver: (value) => Buffer.from(value),
  fromDriver: (value) => new Uint8Array(value),
});

/** Passkeys (decision 126). The private key never leaves the holder's device. */
export const webauthnCredentials = appSchema.table(
  'webauthn_credentials',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: accountId(),
    credentialId: text('credential_id').notNull(),
    publicKey: bytea('public_key').notNull(),
    counter: bigint('counter', { mode: 'number' }).notNull(),
    transports: text('transports').array().notNull(),
    deviceType: text('device_type').notNull(),
    backedUp: boolean('backed_up').notNull(),
    name: text('name').notNull(),
    createdAt: createdAt(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (t) => [
    unique('webauthn_credentials_credential_id_key').on(t.credentialId),
    index('webauthn_credentials_account_idx').on(t.accountId),
  ],
);

/** One-time challenges a passkey signs. */
export const webauthnChallenges = appSchema.table(
  'webauthn_challenges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tokenHash: text('token_hash').notNull(),
    purpose: text('purpose').notNull(),
    challenge: text('challenge').notNull(),
    // Null for a sign in without an e-mail: the key says who it is.
    accountId: uuid('account_id').references(() => accounts.id, {
      onDelete: 'cascade',
    }),
    // The pending second step a `STEP` challenge confirms.
    mfaChallengeId: uuid('mfa_challenge_id').references(
      () => mfaChallenges.id,
      { onDelete: 'cascade' },
    ),
    createdAt: createdAt(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    unique('webauthn_challenges_token_hash_key').on(t.tokenHash),
    index('webauthn_challenges_expires_idx').on(t.expiresAt),
    check(
      'webauthn_challenges_purpose',
      sql`${t.purpose} in ('REGISTER', 'LOGIN', 'STEP')`,
    ),
  ],
);

/**
 * The authenticator app of an account (decision 127). Secrets are encrypted
 * with a key that is not in the database. `pendingSecret` waits for its first
 * code and does not replace the working one until then.
 */
export const totpSecrets = appSchema.table('totp_secrets', {
  accountId: accountId().primaryKey(),
  secret: text('secret'),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  // The holder's own description of the working app.
  name: text('name'),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  // The time step of the last accepted code: a code works once.
  lastUsedStep: bigint('last_used_step', { mode: 'number' }),
  pendingSecret: text('pending_secret'),
  pendingExpiresAt: timestamp('pending_expires_at', { withTimezone: true }),
});
