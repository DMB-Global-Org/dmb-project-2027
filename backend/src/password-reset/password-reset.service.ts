import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, count, desc, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { ActorService } from '../auth/actor.service.js';
import type { RequestMeta } from '../auth/auth.types.js';
import { LoginThrottle, LOGIN_LIMITS } from '../auth/login-throttle.js';
import { hashPassword } from '../auth/password.js';
import { SessionService } from '../auth/session.service.js';
import { appError } from '../common/graphql-error.js';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../db/database.tokens.js';
import {
  accounts,
  mfaChallenges,
  passwordResetTokens,
} from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import {
  hashInvitationToken,
  newInvitationToken,
} from '../invitations/invitation-token.js';
import { OutboxDispatcher } from '../mail/outbox-dispatcher.js';
import { OutboxService } from '../mail/outbox.service.js';

/** Rules of decision 125. */
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
export const PASSWORD_RESET_RESEND_MS = 60 * 1000;
/** Most links sent to one account in an hour. */
export const PASSWORD_RESET_HOURLY_LIMIT = 3;

/**
 * "I forgot my password": a one-time link to the login address. It changes the
 * password only; signing in afterwards, two-factor authentication included,
 * goes as usual. Accounts without a password get their link from the upline
 * (decision 96).
 */
@Injectable()
export class PasswordResetService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tx: TxRunner,
    private readonly actors: ActorService,
    private readonly sessions: SessionService,
    private readonly throttle: LoginThrottle,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly dispatcher: OutboxDispatcher,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Sends a link when the address belongs to an account that may have one. The
   * caller learns nothing either way, so addresses cannot be probed.
   */
  async request(
    emailInput: string,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<void> {
    const ipKey = `reset-ip:${meta.ip ?? 'unknown'}`;
    if (this.throttle.isBlocked(ipKey, LOGIN_LIMITS.perIp, now.getTime())) {
      throw appError('TOO_MANY_ATTEMPTS');
    }
    // Every request counts, so one address of a caller cannot send many mails.
    this.throttle.recordFailure(ipKey, now.getTime());

    const [account] = await this.db
      .select()
      .from(accounts)
      .where(eq(accounts.email, emailInput.trim().toLowerCase()));
    if (!account?.passwordHash || !(await this.mayReset(account.id))) return;

    await this.tx.run(async (tx) => {
      // One request per account at a time, so the limits cannot be raced.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${'password-reset:' + account.id}))`,
      );
      await tx
        .delete(passwordResetTokens)
        .where(
          and(
            eq(passwordResetTokens.accountId, account.id),
            lt(
              passwordResetTokens.createdAt,
              new Date(now.getTime() - 24 * PASSWORD_RESET_TTL_MS),
            ),
          ),
        );
      const [last] = await tx
        .select({ createdAt: passwordResetTokens.createdAt })
        .from(passwordResetTokens)
        .where(eq(passwordResetTokens.accountId, account.id))
        .orderBy(desc(passwordResetTokens.createdAt))
        .limit(1);
      if (
        last &&
        last.createdAt.getTime() + PASSWORD_RESET_RESEND_MS > now.getTime()
      ) {
        return;
      }
      const [recent] = await tx
        .select({ n: count() })
        .from(passwordResetTokens)
        .where(
          and(
            eq(passwordResetTokens.accountId, account.id),
            gt(
              passwordResetTokens.createdAt,
              new Date(now.getTime() - PASSWORD_RESET_TTL_MS),
            ),
          ),
        );
      if ((recent?.n ?? 0) >= PASSWORD_RESET_HOURLY_LIMIT) return;

      await this.revokeOpen(tx, account.id, now);
      const token = newInvitationToken();
      await tx.insert(passwordResetTokens).values({
        accountId: account.id,
        tokenHash: hashInvitationToken(token),
        createdAt: now,
        expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
      });
      await this.outbox.enqueue(tx, {
        type: 'passwordReset',
        recipientEmail: account.email,
        locale: account.locale,
        payload: {
          url: `${this.config.get('APP_BASE_URL', { infer: true })}/reset/${token}`,
          validMinutes: PASSWORD_RESET_TTL_MS / 60_000,
        },
      });
      await this.audit.record(tx, {
        // Nobody is signed in: anyone who knows the address can ask.
        actorAccountId: null,
        action: 'account.password.reset_request',
        objectType: 'account',
        objectId: account.id,
        subjectAccountId: account.id,
        meta,
      });
    });
    this.dispatcher.kick();
  }

  /** The address a usable link belongs to, or null. */
  async preview(
    token: string,
    now = new Date(),
  ): Promise<{ email: string; expiresAt: Date } | null> {
    const link = await this.usable(this.db, token, now);
    return link ? { email: link.email, expiresAt: link.expiresAt } : null;
  }

  /** Sets the new password and signs the account out everywhere. */
  async complete(
    token: string,
    password: string,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<void> {
    // Cheap check first: do not spend a password hash on a dead link.
    if (!(await this.usable(this.db, token, now))) {
      throw appError('PASSWORD_RESET_INVALID');
    }
    const passwordHash = await hashPassword(password);
    const email = await this.tx.run(async (tx) => {
      // Locked and checked again: of two saves with one link, the second fails.
      const link = await this.usable(tx, token, now, { lock: true });
      if (!link) throw appError('PASSWORD_RESET_INVALID');
      await tx
        .update(accounts)
        .set({
          passwordHash,
          // The link reached the holder, so the address is theirs.
          emailVerifiedAt: sql`coalesce(${accounts.emailVerifiedAt}, ${now.toISOString()}::timestamptz)`,
        })
        .where(eq(accounts.id, link.accountId));
      await tx
        .update(passwordResetTokens)
        .set({ consumedAt: now })
        .where(eq(passwordResetTokens.id, link.id));
      // Sessions, trusted devices and half-finished second steps end here.
      await this.sessions.revokeAllFor(link.accountId, tx, now);
      await tx
        .delete(mfaChallenges)
        .where(eq(mfaChallenges.accountId, link.accountId));
      await this.outbox.enqueue(tx, {
        type: 'passwordChanged',
        recipientEmail: link.email,
        locale: link.locale,
        payload: {},
      });
      await this.audit.record(tx, {
        actorAccountId: link.accountId,
        action: 'account.password.reset',
        objectType: 'account',
        objectId: link.accountId,
        subjectAccountId: link.accountId,
        meta,
      });
      return link.email;
    });
    // Failed guesses at the old password no longer lock the holder out.
    this.throttle.reset(`email:${email}`);
    this.dispatcher.kick();
  }

  /** A blocked account gets no link and cannot use one. */
  private async mayReset(accountId: string): Promise<boolean> {
    const auth = await this.actors.load(accountId);
    return auth !== null && auth.actor.state !== 'DEACTIVATED';
  }

  private async usable(
    executor: Database | Tx,
    token: string,
    now: Date,
    options: { lock?: boolean } = {},
  ) {
    const query = executor
      .select({
        id: passwordResetTokens.id,
        accountId: passwordResetTokens.accountId,
        expiresAt: passwordResetTokens.expiresAt,
        email: accounts.email,
        locale: accounts.locale,
      })
      .from(passwordResetTokens)
      .innerJoin(accounts, eq(accounts.id, passwordResetTokens.accountId))
      .where(
        and(
          eq(passwordResetTokens.tokenHash, hashInvitationToken(token)),
          isNull(passwordResetTokens.consumedAt),
          isNull(passwordResetTokens.revokedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      );
    const [link] = await (options.lock ? query.for('update') : query);
    if (!link || !(await this.mayReset(link.accountId))) return null;
    return link;
  }

  private async revokeOpen(tx: Tx, accountId: string, now: Date) {
    await tx
      .update(passwordResetTokens)
      .set({ revokedAt: now })
      .where(
        and(
          eq(passwordResetTokens.accountId, accountId),
          isNull(passwordResetTokens.consumedAt),
          isNull(passwordResetTokens.revokedAt),
        ),
      );
  }
}
