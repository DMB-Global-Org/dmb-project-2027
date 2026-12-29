import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, gt, isNull, lt, sql, sum } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { ActorService } from '../auth/actor.service.js';
import { AuthService, type LoginResult } from '../auth/auth.service.js';
import type { AuthContext, RequestMeta } from '../auth/auth.types.js';
import { LoginThrottle, LOGIN_LIMITS } from '../auth/login-throttle.js';
import { verifyPassword } from '../auth/password.js';
import { SessionService } from '../auth/session.service.js';
import { appError } from '../common/graphql-error.js';
import { DB, type Database } from '../db/database.tokens.js';
import {
  accounts,
  mfaChallenges,
  mfaFailures,
  mfaRecoveryCodes,
  trustedDevices,
} from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import { OutboxDispatcher } from '../mail/outbox-dispatcher.js';
import { OutboxService } from '../mail/outbox.service.js';
import type { SecondFactorChangedMailPayload } from '../mail/templates/second-factor.js';
import {
  hashEmailCode,
  hashRecoveryCode,
  hashToken,
  isEmailCode,
  newEmailCode,
  newRecoveryCode,
  newToken,
  RECOVERY_CODE_COUNT,
} from './mfa-codes.js';
import { deviceName } from './device-name.js';
import {
  PasskeyService,
  type PasskeyProof,
  type PasskeyRequest,
} from './passkey.service.js';
import { TotpService, type TotpSetup } from './totp.service.js';

/** Rules of decision 124. */
export const MFA_CODE_TTL_MS = 10 * 60 * 1000;
export const MFA_CODE_RESEND_MS = 60 * 1000;
export const MFA_CODE_MAX_FAILURES = 5;
export const MFA_CODE_HOURLY_LIMIT = 5;
/** Wrong entries per account before everything is refused for a while. */
export const MFA_ACCOUNT_MAX_FAILURES = 10;
export const MFA_FAILURE_WINDOW_MS = 15 * 60 * 1000;
/** How long a pending second step stays open (codes can be re-sent in it). */
export const MFA_CHALLENGE_TTL_MS = 30 * 60 * 1000;
export const TRUSTED_DEVICE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const HOUR_MS = 60 * 60 * 1000;

export type ChallengePurpose = 'LOGIN' | 'ENABLE' | 'MANAGE';

export interface Challenge {
  token: string;
  /**
   * False when no e-mail went out: the account uses a passkey (the code is sent
   * on request) or the hourly limit stopped it.
   */
  codeSent: boolean;
  /** The step can be passed with a passkey. */
  passkey: boolean;
  /** The step can be passed with a code of the authenticator app. */
  totp: boolean;
  totpName: string | null;
  /** False when the holder turned the e-mailed code off. */
  emailAllowed: boolean;
  resendAt: Date;
}

export type SignIn = LoginResult | { challenge: Challenge };

export interface TrustedDevice {
  token: string;
  expiresAt: Date;
}

/** An e-mailed or recovery code, a passkey, or a code of the app. */
export type SecondFactorEntry = string | PasskeyProof | { totp: string };

/** Outcome of checking an entry; failures must be committed, so no throwing inside. */
type Checked<T> = { ok: true; value: T } | { ok: false; error: Error };

/**
 * Two-factor authentication with an e-mailed code, recovery codes and trusted
 * devices (decision 124). Who may reset somebody else's is decided by `can`.
 */
@Injectable()
export class MfaService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tx: TxRunner,
    private readonly auth: AuthService,
    private readonly actors: ActorService,
    private readonly sessions: SessionService,
    private readonly throttle: LoginThrottle,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly dispatcher: OutboxDispatcher,
    private readonly passkeys: PasskeyService,
    private readonly totp: TotpService,
  ) {}

  // ------------------------------------------------------------- signing in

  async signIn(
    email: string,
    password: string,
    deviceToken: string | undefined,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<SignIn> {
    const auth = await this.auth.checkPassword(email, password, meta, now);
    if (
      !auth.mfaEnabled ||
      (await this.isTrusted(auth.accountId, deviceToken, now))
    ) {
      return this.auth.startSession(auth, meta, now);
    }
    return { challenge: await this.open(auth.accountId, 'LOGIN', now) };
  }

  /** The second step of a sign in: only now is there a session. */
  async verifySignIn(
    token: string,
    entry: SecondFactorEntry,
    trustDevice: boolean,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<LoginResult & { device: TrustedDevice | null }> {
    const { accountId, device } = await this.redeem(
      token,
      'LOGIN',
      entry,
      meta,
      now,
      async (tx, accountId) => ({
        accountId,
        device: trustDevice ? await this.trust(tx, accountId, meta, now) : null,
      }),
    );
    const auth = await this.actors.load(accountId);
    // Blocked between the two steps.
    if (!auth) throw appError('INVALID_CREDENTIALS');
    if (auth.actor.state === 'DEACTIVATED') {
      throw appError('ACCOUNT_DEACTIVATED');
    }
    return { ...(await this.auth.startSession(auth, meta, now)), device };
  }

  /** A new code for a pending step; the previous one stops working. */
  async resend(token: string, now = new Date()): Promise<Challenge> {
    const challenge = await this.tx.run(async (tx) => {
      const row = await this.pending(tx, token, now);
      const methods = await this.methods(tx, row.accountId);
      if (!methods.emailAllowed) throw appError('VALIDATION_FAILED');
      if (row.codeSentAt) {
        const wait =
          row.codeSentAt.getTime() + MFA_CODE_RESEND_MS - now.getTime();
        if (wait > 0) {
          throw appError('EMAIL_CODE_TOO_SOON', {
            retryAfterSeconds: String(Math.ceil(wait / 1000)),
          });
        }
      }
      if (!(await this.sendCode(tx, row.id, row.accountId, token, now))) {
        throw appError('EMAIL_CODE_LIMIT');
      }
      return {
        ...methods,
        token,
        codeSent: true,
        resendAt: new Date(now.getTime() + MFA_CODE_RESEND_MS),
      };
    });
    this.dispatcher.kick();
    return challenge;
  }

  // ------------------------------------------------------- own settings

  async settings(
    accountId: string,
    deviceToken: string | undefined,
    now = new Date(),
  ) {
    const [account] = await this.db
      .select({
        enabledAt: accounts.mfaEnabledAt,
        emailDisabledAt: accounts.mfaEmailDisabledAt,
      })
      .from(accounts)
      .where(eq(accounts.id, accountId));
    const [codes] = await this.db
      .select({ n: count() })
      .from(mfaRecoveryCodes)
      .where(
        and(
          eq(mfaRecoveryCodes.accountId, accountId),
          isNull(mfaRecoveryCodes.usedAt),
        ),
      );
    const devices = await this.db
      .select()
      .from(trustedDevices)
      .where(this.liveDevices(accountId, now))
      .orderBy(desc(trustedDevices.createdAt));
    const current = deviceToken ? hashToken(deviceToken) : null;
    return {
      enabled: account?.enabledAt != null,
      enabledAt: account?.enabledAt ?? null,
      recoveryCodesLeft: codes?.n ?? 0,
      trustedDevices: devices.length,
      trustedDeviceList: devices.map((device) => ({
        id: device.id,
        ...deviceName(device.userAgent),
        addedAt: device.createdAt,
        expiresAt: device.expiresAt,
        current: device.tokenHash === current,
      })),
      thisDeviceTrusted: await this.isTrusted(accountId, deviceToken, now),
      emailCodeEnabled: account?.emailDisabledAt == null,
      passkeys: await this.passkeys.list(accountId),
      passkeyRpId: this.passkeys.relyingParty,
      totpAvailable: this.totp.available,
      totpApp: await this.totp.find(accountId),
    };
  }

  /**
   * The password again, then a code to the login address: the first step of
   * turning 2FA on (`ENABLE`) or of changing it (`MANAGE`).
   */
  async startChange(
    auth: AuthContext,
    purpose: 'ENABLE' | 'MANAGE',
    password: string,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<Challenge> {
    const key = `mfa:${auth.accountId}`;
    if (this.throttle.isBlocked(key, LOGIN_LIMITS.perEmail, now.getTime())) {
      throw appError('TOO_MANY_ATTEMPTS');
    }
    const [account] = await this.db
      .select()
      .from(accounts)
      .where(eq(accounts.id, auth.accountId));
    if (
      !account?.passwordHash ||
      !(await verifyPassword(password, account.passwordHash))
    ) {
      this.throttle.recordFailure(key, now.getTime());
      this.throttle.recordFailure(`ip:${meta.ip ?? 'unknown'}`, now.getTime());
      throw appError('INVALID_CREDENTIALS');
    }
    this.throttle.reset(key);
    if ((account.mfaEnabledAt !== null) !== (purpose === 'MANAGE')) {
      throw appError('VALIDATION_FAILED');
    }
    return this.open(auth.accountId, purpose, now);
  }

  /** Turns 2FA on and returns the recovery codes, shown this one time. */
  async enable(
    auth: AuthContext,
    token: string,
    code: string,
    sessionToken: string,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<string[]> {
    const codes = await this.redeem(
      token,
      'ENABLE',
      code,
      meta,
      now,
      async (tx, accountId) => {
        const changed = await tx
          .update(accounts)
          .set({
            mfaEnabledAt: now,
            // The code just proved the address.
            emailVerifiedAt: sql`coalesce(${accounts.emailVerifiedAt}, ${now.toISOString()}::timestamptz)`,
          })
          .where(
            and(eq(accounts.id, accountId), isNull(accounts.mfaEnabledAt)),
          )
          .returning({ id: accounts.id });
        if (changed.length === 0) throw appError('SECOND_FACTOR_EXPIRED');
        const recovery = await this.newRecoveryCodes(tx, accountId);
        // Sessions opened with the password only end here.
        await this.sessions.revokeOthers(accountId, sessionToken, tx, now);
        await this.record(tx, accountId, 'account.2fa.enable', meta);
        await this.notify(tx, accountId, 'enabled');
        return recovery;
      },
      auth.accountId,
    );
    this.dispatcher.kick();
    return codes;
  }

  async disable(
    auth: AuthContext,
    token: string,
    entry: SecondFactorEntry,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<void> {
    await this.redeem(
      token,
      'MANAGE',
      entry,
      meta,
      now,
      async (tx, accountId) => {
        await this.turnOff(tx, accountId, now);
        await this.record(tx, accountId, 'account.2fa.disable', meta);
        await this.notify(tx, accountId, 'disabled');
      },
      auth.accountId,
    );
    this.dispatcher.kick();
  }

  async regenerateRecoveryCodes(
    auth: AuthContext,
    token: string,
    entry: SecondFactorEntry,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<string[]> {
    return this.redeem(
      token,
      'MANAGE',
      entry,
      meta,
      now,
      async (tx, accountId) => {
        const codes = await this.newRecoveryCodes(tx, accountId);
        await this.record(tx, accountId, 'account.2fa.recovery_codes', meta);
        return codes;
      },
      auth.accountId,
    );
  }

  // ------------------------------------------------------- passkeys

  /** What a passkey has to sign to pass a pending step. Its token is the proof. */
  async passkeyStep(token: string, now = new Date()): Promise<PasskeyRequest> {
    return this.tx.run(async (tx) => {
      const row = await this.pending(tx, token, now);
      // Turning 2FA on proves the e-mail address, not a key.
      if (row.purpose === 'ENABLE') throw appError('PASSKEY_FAILED');
      return this.passkeys.startStep(tx, row.accountId, row.id, now);
    });
  }

  /** A sign in without e-mail and password. */
  async startPasskeyLogin(
    meta: RequestMeta,
    now = new Date(),
  ): Promise<PasskeyRequest> {
    const key = `passkey-ip:${meta.ip ?? 'unknown'}`;
    if (this.throttle.isBlocked(key, LOGIN_LIMITS.perIp, now.getTime())) {
      throw appError('TOO_MANY_ATTEMPTS');
    }
    this.throttle.recordFailure(key, now.getTime());
    return this.passkeys.startLogin(now);
  }

  /** The key checked the person itself: both factors at once. */
  async finishPasskeyLogin(
    proof: PasskeyProof,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<LoginResult> {
    const accountId = await this.tx.run((tx) =>
      this.passkeys.verify(tx, proof, { purpose: 'LOGIN' }, now),
    );
    // Said apart from other failures so the browser can drop a removed key.
    if (!accountId && (await this.passkeys.isUnknown(proof))) {
      throw appError('PASSKEY_UNKNOWN');
    }
    const auth = accountId ? await this.actors.load(accountId) : null;
    if (!auth?.mfaEnabled) throw appError('PASSKEY_FAILED');
    if (auth.actor.state === 'DEACTIVATED') {
      throw appError('ACCOUNT_DEACTIVATED');
    }
    return this.auth.startSession(auth, meta, now);
  }

  /** A confirmed change (`MANAGE`) that lets the browser create a key. */
  async startPasskeyRegistration(
    auth: AuthContext,
    token: string,
    entry: SecondFactorEntry,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<PasskeyRequest> {
    return this.redeem(
      token,
      'MANAGE',
      entry,
      meta,
      now,
      async (tx, accountId) => {
        const { recipientEmail } = await this.recipient(tx, accountId);
        return this.passkeys.startRegistration(
          tx,
          accountId,
          recipientEmail,
          now,
        );
      },
      auth.accountId,
    );
  }

  async addPasskey(
    auth: AuthContext,
    proof: PasskeyProof,
    name: string,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<void> {
    await this.tx.run(async (tx) => {
      await this.lock(tx, auth.accountId);
      await this.requireEnabled(tx, auth.accountId);
      await this.passkeys.finishRegistration(
        tx,
        auth.accountId,
        proof,
        name,
        now,
      );
      await this.record(tx, auth.accountId, 'account.2fa.passkey_add', meta);
      await this.notify(tx, auth.accountId, 'passkeyAdded');
    });
    this.dispatcher.kick();
  }

  async removePasskey(
    auth: AuthContext,
    token: string,
    entry: SecondFactorEntry,
    id: string,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<void> {
    await this.redeem(
      token,
      'MANAGE',
      entry,
      meta,
      now,
      async (tx, accountId) => {
        if (!(await this.passkeys.remove(tx, accountId, id))) {
          throw appError('NOT_FOUND');
        }
        await this.restoreEmailCode(tx, accountId);
        await this.record(tx, accountId, 'account.2fa.passkey_remove', meta);
        await this.notify(tx, accountId, 'passkeyRemoved');
      },
      auth.accountId,
    );
    this.dispatcher.kick();
  }

  // ------------------------------------------------------- authenticator app

  /** A confirmed change (`MANAGE`) that hands out the secret of a new app. */
  async startTotpSetup(
    auth: AuthContext,
    token: string,
    entry: SecondFactorEntry,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<TotpSetup> {
    return this.redeem(
      token,
      'MANAGE',
      entry,
      meta,
      now,
      async (tx, accountId) => {
        const { recipientEmail } = await this.recipient(tx, accountId);
        return this.totp.startSetup(tx, accountId, recipientEmail, now);
      },
      auth.accountId,
    );
  }

  /** The new app proves itself with a code; it replaces the previous one. */
  async confirmTotp(
    auth: AuthContext,
    code: string,
    name: string,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<void> {
    const error = await this.tx.run(async (tx) => {
      await this.lock(tx, auth.accountId);
      await this.requireEnabled(tx, auth.accountId);
      if (await this.tooManyFailures(tx, auth.accountId, now)) {
        return appError('TOO_MANY_ATTEMPTS');
      }
      const result = await this.totp.confirm(
        tx,
        auth.accountId,
        code,
        name,
        now,
      );
      if (result === 'expired') return appError('SECOND_FACTOR_EXPIRED');
      if (result === 'wrong') {
        // Returned, not thrown: the counted failure has to be committed.
        await this.fail(tx, auth.accountId, now);
        return appError('SECOND_FACTOR_INVALID');
      }
      await this.record(tx, auth.accountId, 'account.2fa.totp_add', meta);
      await this.notify(tx, auth.accountId, 'totpAdded');
      return null;
    });
    if (error) throw error;
    this.dispatcher.kick();
  }

  async removeTotp(
    auth: AuthContext,
    token: string,
    entry: SecondFactorEntry,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<void> {
    await this.redeem(
      token,
      'MANAGE',
      entry,
      meta,
      now,
      async (tx, accountId) => {
        await this.totp.remove(tx, accountId);
        await this.restoreEmailCode(tx, accountId);
        await this.record(tx, accountId, 'account.2fa.totp_remove', meta);
        await this.notify(tx, accountId, 'totpRemoved');
      },
      auth.accountId,
    );
    this.dispatcher.kick();
  }

  /** Turning the e-mailed code off needs a key or an app, and a recovery code. */
  async setEmailCode(
    auth: AuthContext,
    token: string,
    entry: SecondFactorEntry,
    enabled: boolean,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<void> {
    await this.redeem(
      token,
      'MANAGE',
      entry,
      meta,
      now,
      async (tx, accountId) => {
        if (!enabled) {
          const [codes] = await tx
            .select({ n: count() })
            .from(mfaRecoveryCodes)
            .where(
              and(
                eq(mfaRecoveryCodes.accountId, accountId),
                isNull(mfaRecoveryCodes.usedAt),
              ),
            );
          const { passkey, totp } = await this.methods(tx, accountId);
          if (!codes?.n || !(passkey || totp)) {
            throw appError('EMAIL_CODE_REQUIRED');
          }
        }
        await tx
          .update(accounts)
          .set({ mfaEmailDisabledAt: enabled ? null : now })
          .where(eq(accounts.id, accountId));
        const change = enabled ? 'emailCodeOn' : 'emailCodeOff';
        await this.record(
          tx,
          accountId,
          enabled ? 'account.2fa.email_code_on' : 'account.2fa.email_code_off',
          meta,
        );
        await this.notify(tx, accountId, change);
      },
      auth.accountId,
    );
    this.dispatcher.kick();
  }

  /** Every trusted browser has to pass the second step again. */
  async forgetDevices(
    auth: AuthContext,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<void> {
    await this.tx.run(async (tx) => {
      await tx
        .update(trustedDevices)
        .set({ revokedAt: now })
        .where(this.liveDevices(auth.accountId, now));
      await this.record(
        tx,
        auth.accountId,
        'account.2fa.forget_devices',
        meta,
      );
    });
  }

  /** One browser of one's own; like forgetting all, it needs no confirmation. */
  async forgetDevice(
    auth: AuthContext,
    id: string,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<void> {
    await this.tx.run(async (tx) => {
      const revoked = await tx
        .update(trustedDevices)
        .set({ revokedAt: now })
        .where(
          and(
            eq(trustedDevices.id, id),
            this.liveDevices(auth.accountId, now),
          ),
        )
        .returning({ id: trustedDevices.id });
      if (revoked.length === 0) throw appError('NOT_FOUND');
      await this.record(tx, auth.accountId, 'account.2fa.forget_device', meta);
    });
  }

  /**
   * Somebody else turns an account's 2FA off (lost phone or mailbox). The
   * caller has asked `can` and writes the log entry in the same transaction.
   */
  async reset(tx: Tx, accountId: string, now = new Date()): Promise<void> {
    await this.turnOff(tx, accountId, now);
    await this.notify(tx, accountId, 'reset');
  }

  // ------------------------------------------------------------- helpers

  /** One second-factor operation per account at a time, so limits hold. */
  private async lock(tx: Tx, accountId: string): Promise<void> {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${'mfa:' + accountId}))`,
    );
  }

  private async open(
    accountId: string,
    purpose: ChallengePurpose,
    now: Date,
  ): Promise<Challenge> {
    const token = newToken();
    const { codeSent, methods } = await this.tx.run(async (tx) => {
      await this.lock(tx, accountId);
      // Housekeeping: nothing here is needed after an hour.
      await tx
        .delete(mfaChallenges)
        .where(
          and(
            eq(mfaChallenges.accountId, accountId),
            lt(mfaChallenges.createdAt, new Date(now.getTime() - HOUR_MS)),
          ),
        );
      await tx
        .delete(mfaFailures)
        .where(
          and(
            eq(mfaFailures.accountId, accountId),
            lt(
              mfaFailures.createdAt,
              new Date(now.getTime() - MFA_FAILURE_WINDOW_MS),
            ),
          ),
        );
      const [row] = await tx
        .insert(mfaChallenges)
        .values({
          tokenHash: hashToken(token),
          accountId,
          purpose,
          createdAt: now,
          expiresAt: new Date(now.getTime() + MFA_CHALLENGE_TTL_MS),
        })
        .returning({ id: mfaChallenges.id });
      const methods = await this.methods(tx, accountId);
      return {
        methods,
        // With a key the e-mail goes out only when asked for.
        codeSent:
          methods.passkey || methods.totp
          ? false
          : await this.sendCode(tx, row!.id, accountId, token, now),
      };
    });
    this.dispatcher.kick();
    return {
      ...methods,
      token,
      codeSent,
      // Nothing sent yet and a key at hand: the code can be asked for at once.
      resendAt: new Date(
        now.getTime() +
          (methods.passkey || methods.totp ? 0 : MFA_CODE_RESEND_MS),
      ),
    };
  }

  private async methods(tx: Tx, accountId: string) {
    const [account] = await tx
      .select({ emailDisabledAt: accounts.mfaEmailDisabledAt })
      .from(accounts)
      .where(eq(accounts.id, accountId));
    const passkey = (await this.passkeys.count(accountId, tx)) > 0;
    const app = await this.totp.find(accountId, tx);
    const totp = app !== null;
    return {
      passkey,
      totp,
      totpName: app?.name ?? null,
      emailAllowed: !(passkey || totp) || account?.emailDisabledAt == null,
    };
  }

  /** Without a key and an app the e-mailed code is the method again. */
  private async restoreEmailCode(tx: Tx, accountId: string): Promise<void> {
    const { passkey, totp } = await this.methods(tx, accountId);
    if (passkey || totp) return;
    await tx
      .update(accounts)
      .set({ mfaEmailDisabledAt: null })
      .where(eq(accounts.id, accountId));
  }

  private async tooManyFailures(
    tx: Tx,
    accountId: string,
    now: Date,
  ): Promise<boolean> {
    const [failures] = await tx
      .select({ n: count() })
      .from(mfaFailures)
      .where(
        and(
          eq(mfaFailures.accountId, accountId),
          gt(
            mfaFailures.createdAt,
            new Date(now.getTime() - MFA_FAILURE_WINDOW_MS),
          ),
        ),
      );
    return (failures?.n ?? 0) >= MFA_ACCOUNT_MAX_FAILURES;
  }

  private async requireEnabled(tx: Tx, accountId: string): Promise<void> {
    const [account] = await tx
      .select({ enabledAt: accounts.mfaEnabledAt })
      .from(accounts)
      .where(eq(accounts.id, accountId));
    if (!account?.enabledAt) throw appError('SECOND_FACTOR_EXPIRED');
  }

  /** False when the account already got its codes for this hour. */
  private async sendCode(
    tx: Tx,
    challengeId: string,
    accountId: string,
    token: string,
    now: Date,
  ): Promise<boolean> {
    const [sent] = await tx
      .select({ n: sum(mfaChallenges.codesSent).mapWith(Number) })
      .from(mfaChallenges)
      .where(
        and(
          eq(mfaChallenges.accountId, accountId),
          gt(mfaChallenges.createdAt, new Date(now.getTime() - HOUR_MS)),
        ),
      );
    if ((sent?.n ?? 0) >= MFA_CODE_HOURLY_LIMIT) return false;

    const code = newEmailCode();
    await tx
      .update(mfaChallenges)
      .set({
        codeHash: hashEmailCode(token, code),
        codeSentAt: now,
        codeExpiresAt: new Date(now.getTime() + MFA_CODE_TTL_MS),
        codesSent: sql`${mfaChallenges.codesSent} + 1`,
        failedAttempts: 0,
      })
      .where(eq(mfaChallenges.id, challengeId));
    const recipient = await this.recipient(tx, accountId);
    await this.outbox.enqueue(tx, {
      type: 'secondFactorCode',
      ...recipient,
      payload: { code, validMinutes: MFA_CODE_TTL_MS / 60_000 },
    });
    return true;
  }

  /** An open step, its account locked until the transaction ends. */
  private async pending(tx: Tx, token: string, now: Date) {
    const query = () =>
      tx
        .select()
        .from(mfaChallenges)
        .where(
          and(
            eq(mfaChallenges.tokenHash, hashToken(token)),
            isNull(mfaChallenges.consumedAt),
            gt(mfaChallenges.expiresAt, now),
          ),
        )
        .orderBy(desc(mfaChallenges.createdAt));
    const [found] = await query();
    if (!found) throw appError('SECOND_FACTOR_EXPIRED');
    await this.lock(tx, found.accountId);
    // Read again: it may have been used while we waited for the lock.
    const [row] = await query();
    if (!row) throw appError('SECOND_FACTOR_EXPIRED');
    return row;
  }

  /**
   * Checks a code or a passkey against a pending step and, when it is
   * right, uses the step up and runs `then` in the same transaction. A wrong
   * entry is counted and that count is committed.
   */
  private async redeem<T>(
    token: string,
    purpose: ChallengePurpose,
    entry: SecondFactorEntry,
    meta: RequestMeta,
    now: Date,
    then: (tx: Tx, accountId: string) => Promise<T>,
    ownerId?: string,
  ): Promise<T> {
    const result = await this.tx.run(async (tx): Promise<Checked<T>> => {
      const row = await this.pending(tx, token, now);
      if (row.purpose !== purpose || (ownerId && row.accountId !== ownerId)) {
        throw appError('SECOND_FACTOR_EXPIRED');
      }
      if (await this.tooManyFailures(tx, row.accountId, now)) {
        return { ok: false, error: appError('TOO_MANY_ATTEMPTS') };
      }

      const code = typeof entry === 'string' ? entry.trim() : null;
      if (typeof entry === 'object' && 'totp' in entry) {
        if (
          purpose === 'ENABLE' ||
          !(await this.totp.verify(tx, row.accountId, entry.totp, now))
        ) {
          await this.fail(tx, row.accountId, now);
          return { ok: false, error: appError('SECOND_FACTOR_INVALID') };
        }
      } else if (code === null) {
        const signer = await this.passkeys.verify(
          tx,
          entry as PasskeyProof,
          {
            purpose: 'STEP',
            mfaChallengeId: row.id,
            accountId: row.accountId,
          },
          now,
        );
        if (purpose === 'ENABLE' || !signer) {
          await this.fail(tx, row.accountId, now);
          return { ok: false, error: appError('PASSKEY_FAILED') };
        }
      } else if (isEmailCode(code)) {
        if (
          !(await this.methods(tx, row.accountId)).emailAllowed ||
          !row.codeHash ||
          !row.codeExpiresAt ||
          row.codeExpiresAt <= now ||
          row.failedAttempts >= MFA_CODE_MAX_FAILURES
        ) {
          return { ok: false, error: appError('EMAIL_CODE_EXPIRED') };
        }
        if (row.codeHash !== hashEmailCode(token, code)) {
          const failed = row.failedAttempts + 1;
          await tx
            .update(mfaChallenges)
            .set({ failedAttempts: failed })
            .where(eq(mfaChallenges.id, row.id));
          await this.fail(tx, row.accountId, now);
          return {
            ok: false,
            error:
              failed >= MFA_CODE_MAX_FAILURES
                ? appError('EMAIL_CODE_EXPIRED')
                : appError('SECOND_FACTOR_INVALID', {
                    attemptsLeft: String(MFA_CODE_MAX_FAILURES - failed),
                  }),
          };
        }
      } else {
        // A recovery code cannot turn 2FA on: there is none yet.
        const used = await tx
          .update(mfaRecoveryCodes)
          .set({ usedAt: now })
          .where(
            and(
              eq(mfaRecoveryCodes.accountId, row.accountId),
              eq(mfaRecoveryCodes.codeHash, hashRecoveryCode(code)),
              isNull(mfaRecoveryCodes.usedAt),
            ),
          )
          .returning({ id: mfaRecoveryCodes.id });
        if (used.length === 0) {
          await this.fail(tx, row.accountId, now);
          return { ok: false, error: appError('SECOND_FACTOR_INVALID') };
        }
        await this.record(
          tx,
          row.accountId,
          'account.2fa.recovery_code_used',
          meta,
        );
      }
      await tx
        .update(mfaChallenges)
        .set({ consumedAt: now })
        .where(eq(mfaChallenges.id, row.id));
      return { ok: true, value: await then(tx, row.accountId) };
    });
    if (!result.ok) throw result.error;
    return result.value;
  }

  private async fail(tx: Tx, accountId: string, now: Date): Promise<void> {
    await tx.insert(mfaFailures).values({ accountId, createdAt: now });
  }

  private liveDevices(accountId: string, now: Date) {
    return and(
      eq(trustedDevices.accountId, accountId),
      isNull(trustedDevices.revokedAt),
      gt(trustedDevices.expiresAt, now),
    );
  }

  private async isTrusted(
    accountId: string,
    token: string | undefined,
    now: Date,
  ): Promise<boolean> {
    if (!token) return false;
    const [row] = await this.db
      .select({ id: trustedDevices.id })
      .from(trustedDevices)
      .where(
        and(
          eq(trustedDevices.tokenHash, hashToken(token)),
          this.liveDevices(accountId, now),
        ),
      );
    return row !== undefined;
  }

  private async trust(
    tx: Tx,
    accountId: string,
    meta: RequestMeta,
    now: Date,
  ): Promise<TrustedDevice> {
    const token = newToken();
    const expiresAt = new Date(now.getTime() + TRUSTED_DEVICE_TTL_MS);
    await tx.insert(trustedDevices).values({
      tokenHash: hashToken(token),
      accountId,
      createdAt: now,
      expiresAt,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    await this.record(tx, accountId, 'account.2fa.trust_device', meta);
    return { token, expiresAt };
  }

  private async newRecoveryCodes(tx: Tx, accountId: string): Promise<string[]> {
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, newRecoveryCode);
    await tx
      .delete(mfaRecoveryCodes)
      .where(eq(mfaRecoveryCodes.accountId, accountId));
    await tx.insert(mfaRecoveryCodes).values(
      codes.map((code) => ({ accountId, codeHash: hashRecoveryCode(code) })),
    );
    return codes;
  }

  private async turnOff(tx: Tx, accountId: string, now: Date): Promise<void> {
    await this.lock(tx, accountId);
    await tx
      .update(accounts)
      .set({ mfaEnabledAt: null, mfaEmailDisabledAt: null })
      .where(eq(accounts.id, accountId));
    await this.passkeys.removeAll(tx, accountId);
    await this.totp.remove(tx, accountId);
    await tx
      .delete(mfaRecoveryCodes)
      .where(eq(mfaRecoveryCodes.accountId, accountId));
    await tx.delete(mfaChallenges).where(eq(mfaChallenges.accountId, accountId));
    await tx
      .update(trustedDevices)
      .set({ revokedAt: now })
      .where(this.liveDevices(accountId, now));
  }

  private async recipient(tx: Tx, accountId: string) {
    const [account] = await tx
      .select({ recipientEmail: accounts.email, locale: accounts.locale })
      .from(accounts)
      .where(eq(accounts.id, accountId));
    return account!;
  }

  private async notify(
    tx: Tx,
    accountId: string,
    change: SecondFactorChangedMailPayload['change'],
  ): Promise<void> {
    await this.outbox.enqueue(tx, {
      type: 'secondFactorChanged',
      ...(await this.recipient(tx, accountId)),
      payload: { change },
    });
  }

  /** A log entry about one's own account; never a code or a token. */
  private async record(
    tx: Tx,
    accountId: string,
    action: string,
    meta: RequestMeta,
  ): Promise<void> {
    await this.audit.record(tx, {
      actorAccountId: accountId,
      action,
      objectType: 'account',
      objectId: accountId,
      subjectAccountId: accountId,
      meta,
    });
  }
}
