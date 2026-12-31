import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { ActorService } from '../auth/actor.service.js';
import type { AuthContext, RequestMeta } from '../auth/auth.types.js';
import { hashPassword } from '../auth/password.js';
import { EmailVerificationService } from '../email-verification/email-verification.service.js';
import {
  pgConstraintName,
  pgErrorCode,
  PG_UNIQUE_VIOLATION,
} from '../db/pg-error.js';
import { SessionService } from '../auth/session.service.js';
import { linkContactToAccount } from '../contacts/link-contact.js';
import { appError } from '../common/graphql-error.js';
import { DB, type Database } from '../db/database.tokens.js';
import { orgTables } from '../db/org/org-tables.js';
import { accountSetupTokens, accounts } from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import { hashInvitationToken } from '../invitations/invitation-token.js';

/**
 * The holder of an imported account sets a password from the link their
 * sponsor sent (decision 96), and is logged in. Completing the profile and
 * the activation then go as for any other account (decisions 85, 95).
 */
@Injectable()
export class AccountSetupService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tx: TxRunner,
    private readonly sessions: SessionService,
    private readonly actors: ActorService,
    private readonly audit: AuditService,
    private readonly verification: EmailVerificationService,
  ) {}

  /** The link's account, or null when the link cannot be used. */
  async preview(
    token: string,
    now = new Date(),
  ): Promise<{ email: string; expiresAt: Date } | null> {
    const usable = await this.usable(this.db, token, now);
    return usable ? { email: usable.email, expiresAt: usable.expiresAt } : null;
  }

  /** Sends a code to the address typed on the page (decision 116). */
  async sendEmailCode(
    token: string,
    email: string,
    now = new Date(),
  ): Promise<{ expiresAt: Date; resendAt: Date }> {
    const link = await this.usable(this.db, token, now);
    if (!link) throw appError('SETUP_LINK_INVALID');
    return this.verification.send('SETUP', token, email, link.locale, now);
  }

  async confirmEmailCode(
    token: string,
    email: string,
    code: string,
    now = new Date(),
  ): Promise<void> {
    if (!(await this.usable(this.db, token, now))) {
      throw appError('SETUP_LINK_INVALID');
    }
    await this.verification.confirm('SETUP', token, email, code, now);
  }

  async complete(
    token: string,
    email: string,
    password: string,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<{ auth: AuthContext; token: string; expiresAt: Date }> {
    // Cheap check first: do not spend a password hash on a dead link.
    if (!(await this.usable(this.db, token, now))) {
      throw appError('SETUP_LINK_INVALID');
    }
    const passwordHash = await hashPassword(password);

    const accountId = await this.tx.run(async (tx) => {
      // Locked and checked again: of two saves with one link, the second fails.
      const link = await this.usable(tx, token, now, { lock: true });
      if (!link) throw appError('SETUP_LINK_INVALID');
      // The address must have been proved with a code (decision 116); the
      // holder may have typed another one than the account had.
      await this.verification.consumeVerified(tx, 'SETUP', token, email, now);
      try {
        await tx
          .update(accounts)
          .set({ passwordHash, email, emailVerifiedAt: now })
          .where(eq(accounts.id, link.accountId));
      } catch (error) {
        if (
          pgErrorCode(error) === PG_UNIQUE_VIOLATION &&
          pgConstraintName(error) === 'accounts_email_key'
        ) {
          throw appError('EMAIL_TAKEN', { field: 'email' });
        }
        throw error;
      }
      if (email !== link.email) {
        await this.audit.record(tx, {
          actorAccountId: link.accountId,
          action: 'account.email.change',
          objectType: 'account',
          objectId: link.accountId,
          subjectAccountId: link.accountId,
          before: { email: link.email },
          after: { email },
          meta,
        });
      }
      await this.audit.record(tx, {
        actorAccountId: link.accountId,
        action: 'account.email.verify',
        objectType: 'account',
        objectId: link.accountId,
        subjectAccountId: link.accountId,
        meta,
      });
      await tx
        .update(accountSetupTokens)
        .set({ consumedAt: now })
        .where(eq(accountSetupTokens.id, link.id));
      const { partners } = orgTables(link.orgSchema!);
      const [partner] = await tx
        .select({ sponsor: partners.recommenderId })
        .from(partners)
        .where(eq(partners.accountId, link.accountId));
      await linkContactToAccount(
        tx,
        this.audit,
        {
          accountId: link.accountId,
          email,
          sponsorAccountId: partner?.sponsor ?? null,
        },
        meta,
      );
      await this.audit.record(tx, {
        actorAccountId: link.accountId,
        action: 'account.setup_complete',
        objectType: 'account',
        objectId: link.accountId,
        subjectAccountId: link.accountId,
        meta,
      });
      return link.accountId;
    });

    const session = await this.sessions.create(accountId, meta, now);
    const auth = await this.actors.load(accountId);
    // Not reachable: the account exists and has a Partner row.
    if (!auth) throw new Error('Account cannot be loaded after setup');
    return { auth, token: session.token, expiresAt: session.expiresAt };
  }

  /**
   * A link that works: not used, not replaced, not expired, for an account
   * that still has no password and is neither deactivated nor removed.
   */
  private async usable(
    executor: Database | Tx,
    token: string,
    now: Date,
    options: { lock?: boolean } = {},
  ) {
    const query = executor
      .select({
        id: accountSetupTokens.id,
        accountId: accountSetupTokens.accountId,
        expiresAt: accountSetupTokens.expiresAt,
        email: accounts.email,
        locale: accounts.locale,
        orgSchema: accounts.orgSchema,
        passwordHash: accounts.passwordHash,
      })
      .from(accountSetupTokens)
      .innerJoin(accounts, eq(accounts.id, accountSetupTokens.accountId))
      .where(
        and(
          eq(accountSetupTokens.tokenHash, hashInvitationToken(token)),
          isNull(accountSetupTokens.consumedAt),
          isNull(accountSetupTokens.revokedAt),
          gt(accountSetupTokens.expiresAt, now),
        ),
      );
    const [link] = await (options.lock ? query.for('update') : query);
    if (!link || link.passwordHash !== null || !link.orgSchema) return null;

    const { partners } = orgTables(link.orgSchema);
    const [partner] = await executor
      .select({ state: partners.state, removedAt: partners.removedAt })
      .from(partners)
      .where(eq(partners.accountId, link.accountId));
    if (!partner || partner.removedAt || partner.state === 'DEACTIVATED') {
      return null;
    }
    return link;
  }
}
