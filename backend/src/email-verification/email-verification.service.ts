import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import { appError } from '../common/graphql-error.js';
import { DB, type Database } from '../db/database.tokens.js';
import { emailVerificationCodes } from '../db/schema/index.js';
import type { Tx } from '../db/tx-runner.js';
import { OutboxService } from '../mail/outbox.service.js';
import { hashInvitationToken } from '../invitations/invitation-token.js';

export type VerificationPurpose = 'SETUP' | 'REGISTER';

/** Rules of decision 116. */
export const EMAIL_CODE_TTL_MS = 10 * 60 * 1000;
export const EMAIL_CODE_RESEND_MS = 60 * 1000;
export const EMAIL_CODE_MAX_FAILURES = 5;
/** Most codes sent per link, and per address, in one hour. */
export const EMAIL_CODE_HOURLY_LIMIT = 5;
/** How long a verified address stays valid for saving the password. */
export const EMAIL_VERIFIED_TTL_MS = 30 * 60 * 1000;

const HOUR_MS = 60 * 60 * 1000;

function hashCode(token: string, email: string, code: string): string {
  return createHash('sha256')
    .update(`${hashInvitationToken(token)}\n${email}\n${code}`)
    .digest('hex');
}

/**
 * Proves that the person at a setup or registration link owns the e-mail
 * address they typed (decision 116): a six-digit code goes to that address and
 * has to be entered on the page. The caller has already checked that the link
 * itself works; this service only knows about codes.
 */
@Injectable()
export class EmailVerificationService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly outbox: OutboxService,
  ) {}

  /** Sends a new code (the previous one of the link stops working). */
  async send(
    purpose: VerificationPurpose,
    token: string,
    email: string,
    locale: string,
    now = new Date(),
  ): Promise<{ expiresAt: Date; resendAt: Date }> {
    const tokenHash = hashInvitationToken(token);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const expiresAt = new Date(now.getTime() + EMAIL_CODE_TTL_MS);

    return this.db.transaction(async (tx) => {
      // One request per link at a time, so the limits below cannot be raced.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${'email-code:' + tokenHash}))`,
      );

      const [last] = await tx
        .select({ createdAt: emailVerificationCodes.createdAt })
        .from(emailVerificationCodes)
        .where(eq(emailVerificationCodes.tokenHash, tokenHash))
        .orderBy(desc(emailVerificationCodes.createdAt))
        .limit(1);
      if (last) {
        const wait =
          last.createdAt.getTime() + EMAIL_CODE_RESEND_MS - now.getTime();
        if (wait > 0) {
          throw appError('EMAIL_CODE_TOO_SOON', {
            retryAfterSeconds: String(Math.ceil(wait / 1000)),
          });
        }
      }
      const since = new Date(now.getTime() - HOUR_MS);
      const [perLink] = await tx
        .select({ n: count() })
        .from(emailVerificationCodes)
        .where(
          and(
            eq(emailVerificationCodes.tokenHash, tokenHash),
            gt(emailVerificationCodes.createdAt, since),
          ),
        );
      const [perEmail] = await tx
        .select({ n: count() })
        .from(emailVerificationCodes)
        .where(
          and(
            eq(emailVerificationCodes.email, email),
            gt(emailVerificationCodes.createdAt, since),
          ),
        );
      if (
        (perLink?.n ?? 0) >= EMAIL_CODE_HOURLY_LIMIT ||
        (perEmail?.n ?? 0) >= EMAIL_CODE_HOURLY_LIMIT
      ) {
        throw appError('EMAIL_CODE_LIMIT');
      }

      await tx
        .update(emailVerificationCodes)
        .set({ replacedAt: now })
        .where(
          and(
            eq(emailVerificationCodes.tokenHash, tokenHash),
            isNull(emailVerificationCodes.replacedAt),
            isNull(emailVerificationCodes.consumedAt),
          ),
        );
      await tx.insert(emailVerificationCodes).values({
        purpose,
        tokenHash,
        email,
        codeHash: hashCode(token, email, code),
        createdAt: now,
        expiresAt,
      });
      await this.outbox.enqueue(tx, {
        type: 'emailVerification',
        recipientEmail: email,
        locale,
        payload: { code, validMinutes: EMAIL_CODE_TTL_MS / 60_000 },
      });
      return {
        expiresAt,
        resendAt: new Date(now.getTime() + EMAIL_CODE_RESEND_MS),
      };
    });
  }

  /** Checks the code the person typed; a right one marks the address verified. */
  async confirm(
    purpose: VerificationPurpose,
    token: string,
    email: string,
    code: string,
    now = new Date(),
  ): Promise<void> {
    const tokenHash = hashInvitationToken(token);
    const [row] = await this.db
      .select()
      .from(emailVerificationCodes)
      .where(
        and(
          eq(emailVerificationCodes.purpose, purpose),
          eq(emailVerificationCodes.tokenHash, tokenHash),
          eq(emailVerificationCodes.email, email),
          isNull(emailVerificationCodes.replacedAt),
          isNull(emailVerificationCodes.consumedAt),
        ),
      )
      .orderBy(desc(emailVerificationCodes.createdAt))
      .limit(1);
    if (!row || row.expiresAt <= now) throw appError('EMAIL_CODE_EXPIRED');
    if (row.verifiedAt) return;

    // Take one attempt first, atomically: parallel guesses cannot exceed the limit.
    const [taken] = await this.db
      .update(emailVerificationCodes)
      .set({
        failedAttempts: sql`${emailVerificationCodes.failedAttempts} + 1`,
      })
      .where(
        and(
          eq(emailVerificationCodes.id, row.id),
          lt(emailVerificationCodes.failedAttempts, EMAIL_CODE_MAX_FAILURES),
          isNull(emailVerificationCodes.verifiedAt),
        ),
      )
      .returning({ failed: emailVerificationCodes.failedAttempts });
    if (!taken) throw appError('EMAIL_CODE_EXPIRED');

    const expected = Buffer.from(row.codeHash);
    const given = Buffer.from(hashCode(token, email, code));
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      if (taken.failed >= EMAIL_CODE_MAX_FAILURES) {
        throw appError('EMAIL_CODE_EXPIRED');
      }
      throw appError('EMAIL_CODE_INVALID', {
        attemptsLeft: String(EMAIL_CODE_MAX_FAILURES - taken.failed),
      });
    }
    await this.db
      .update(emailVerificationCodes)
      .set({ verifiedAt: now })
      .where(eq(emailVerificationCodes.id, row.id));
  }

  /**
   * In the transaction that saves the password: the address must have been
   * verified for this link a moment ago. Uses the proof up.
   */
  async consumeVerified(
    tx: Tx,
    purpose: VerificationPurpose,
    token: string,
    email: string,
    now = new Date(),
  ): Promise<void> {
    const tokenHash = hashInvitationToken(token);
    const used = await tx
      .update(emailVerificationCodes)
      .set({ consumedAt: now })
      .where(
        and(
          eq(emailVerificationCodes.purpose, purpose),
          eq(emailVerificationCodes.tokenHash, tokenHash),
          eq(emailVerificationCodes.email, email),
          isNull(emailVerificationCodes.replacedAt),
          isNull(emailVerificationCodes.consumedAt),
          gt(
            emailVerificationCodes.verifiedAt,
            new Date(now.getTime() - EMAIL_VERIFIED_TTL_MS),
          ),
        ),
      )
      .returning({ id: emailVerificationCodes.id });
    if (used.length === 0) throw appError('EMAIL_NOT_VERIFIED');
  }
}
