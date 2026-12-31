import { CaretakerMoveService } from '../contacts/caretaker-move.service.js';
import { Injectable } from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { ActorService } from '../auth/actor.service.js';
import type { AuthContext, RequestMeta } from '../auth/auth.types.js';
import { hashPassword } from '../auth/password.js';
import { SessionService } from '../auth/session.service.js';
import { EmailVerificationService } from '../email-verification/email-verification.service.js';
import { linkContactToAccount } from '../contacts/link-contact.js';
import { appError } from '../common/graphql-error.js';
import {
  pgConstraintName,
  pgErrorCode,
  PG_UNIQUE_VIOLATION,
} from '../db/pg-error.js';
import { orgTables } from '../db/org/org-tables.js';
import {
  accounts,
  importWaiting,
  invitations,
  orgSchemas,
} from '../db/schema/index.js';
import { TxRunner } from '../db/tx-runner.js';
import { OrgSchemaService } from '../org/org-schema.service.js';
import { PlacementService } from '../structure/placement.service.js';
import { RelationLoader } from '../structure/relation-loader.js';
import { hashInvitationToken } from './invitation-token.js';
import { InvitationsService } from './invitations.service.js';

export interface RegistrationInput {
  email: string;
  password: string;
  /** ISO 3166-1 alpha-2, upper case. */
  country: string;
  partnerNumber: string;
}

export interface RegistrationResult {
  auth: AuthContext;
  token: string;
  expiresAt: Date;
}

@Injectable()
export class RegistrationService {
  constructor(
    private readonly moves: CaretakerMoveService,
    private readonly tx: TxRunner,
    private readonly invitations: InvitationsService,
    private readonly orgs: OrgSchemaService,
    private readonly actors: ActorService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly relations: RelationLoader,
    private readonly placement: PlacementService,
    private readonly verification: EmailVerificationService,
  ) {}

  /** Sends a six-digit code to the address typed in the form (decision 116). */
  async sendEmailCode(
    token: string,
    email: string,
    now = new Date(),
  ): Promise<{ expiresAt: Date; resendAt: Date }> {
    const invitation = await this.invitations.findUsable(token, now);
    if (!invitation) throw appError('INVITATION_INVALID');
    return this.verification.send(
      'REGISTER',
      token,
      email,
      invitation.locale,
      now,
    );
  }

  async confirmEmailCode(
    token: string,
    email: string,
    code: string,
    now = new Date(),
  ): Promise<void> {
    if (!(await this.invitations.findUsable(token, now))) {
      throw appError('INVITATION_INVALID');
    }
    await this.verification.confirm('REGISTER', token, email, code, now);
  }

  /**
   * Saves the account behind a registration link and logs it in. Everything
   * happens in one transaction: using up the link, creating the account, its
   * Partner row and (for a Platinum link) the new organization schema. Any
   * failure leaves the link usable and nothing behind.
   */
  async register(
    token: string,
    input: RegistrationInput,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<RegistrationResult> {
    // Cheap check first: do not spend a password hash on a dead link.
    const preview = await this.invitations.findUsable(token, now);
    if (!preview) throw appError('INVITATION_INVALID');
    const passwordHash = await hashPassword(input.password);

    const accountId = await this.tx.run(async (tx) => {
      // A person joining an organization takes its structure lock first, like
      // moves, removals and promotions, so a promotion cannot carry the branch
      // away while the new row is being added. The lock comes before the row
      // lock on the invitation (a promotion updates invitations: no deadlock).
      if (preview.kind === 'PARTNER' && preview.orgSchema) {
        await this.relations.lockOrg(tx, preview.orgSchema);
      }
      // Lock the row: of two simultaneous saves with one link, the second
      // waits, then sees it used (the condition is re-checked after the lock).
      const [invitation] = await tx
        .select()
        .from(invitations)
        .where(
          and(
            eq(invitations.tokenHash, hashInvitationToken(token)),
            isNull(invitations.consumedAt),
            gt(invitations.expiresAt, now),
          ),
        )
        .for('update');
      if (
        !invitation ||
        // A promotion moved the link to another organization meanwhile.
        invitation.orgSchema !== preview.orgSchema ||
        !(await this.invitations.inviterMayInvite(
          invitation.inviterAccountId,
        )) ||
        (await this.invitations.recommenderRemoved(invitation))
      ) {
        throw appError('INVITATION_INVALID');
      }

      // A link from the waiting room (decision 101): the number and country
      // are the ones from the export, whatever the form says.
      let waiting: typeof importWaiting.$inferSelect | undefined;
      if (invitation.waitingId) {
        [waiting] = await tx
          .select()
          .from(importWaiting)
          .where(eq(importWaiting.id, invitation.waitingId))
          .for('update');
        if (
          !waiting ||
          waiting.consumedAt ||
          waiting.discardedAt ||
          waiting.orgSchema !== invitation.orgSchema
        ) {
          throw appError('INVITATION_INVALID');
        }
      }
      const country = waiting?.partnerCountry ?? input.country;
      const partnerNumber = waiting?.partnerNumber ?? input.partnerNumber;

      // The number must come from the organization's SLOS/CLOS group
      // (decision 92); read after the lock, so it is the link's current one.
      const countries = await this.invitations.partnerCountries(invitation, tx);
      if (!countries.includes(country)) {
        throw appError('PARTNER_COUNTRY_NOT_ALLOWED', { field: 'country' });
      }

      const isPlatinum = invitation.kind === 'PLATINUM';
      // A Platinum link founds a new organization (decision 68).
      const orgSchema = isPlatinum
        ? await this.orgs.create(tx)
        : invitation.orgSchema!;

      // The address must have been proved with a code (decision 116).
      await this.verification.consumeVerified(
        tx,
        'REGISTER',
        token,
        input.email,
        now,
      );

      let account: { id: string };
      try {
        [account] = await tx
          .insert(accounts)
          .values({
            email: input.email,
            passwordHash,
            emailVerifiedAt: now,
            orgSchema,
            locale: invitation.locale,
            partnerNumber,
            partnerCountry: country,
          })
          .returning({ id: accounts.id });
      } catch (error) {
        if (pgErrorCode(error) === PG_UNIQUE_VIOLATION) {
          const constraint = pgConstraintName(error);
          if (constraint === 'accounts_email_key')
            throw appError('EMAIL_TAKEN');
          if (constraint === 'accounts_partner_number_key') {
            throw appError('PARTNER_NUMBER_TAKEN');
          }
        }
        throw error;
      }
      const newId = account!.id;

      const role = isPlatinum ? 'PLATINUM' : 'GENERAL';
      const { partners, roleHistory } = orgTables(orgSchema);
      await tx.insert(partners).values({
        accountId: newId,
        role,
        // Both stages of activation still ahead (decisions 73, 76).
        state: 'PENDING_ACTIVATION',
        recommenderId: invitation.recommenderAccountId,
        invitedById: invitation.inviterAccountId,
      });
      await tx.insert(roleHistory).values({
        accountId: newId,
        role,
        changedBy: invitation.inviterAccountId,
      });
      if (isPlatinum) {
        await tx
          .update(orgSchemas)
          .set({ rootAccountId: newId })
          .where(eq(orgSchemas.name, orgSchema));
      }

      await tx
        .update(invitations)
        .set({ consumedAt: now, consumedByAccountId: newId })
        .where(eq(invitations.id, invitation.id));

      // Decision 101: the person from the waiting room goes where the export
      // puts them, and everybody who waited for this account is moved under it.
      let finalRecommenderId = invitation.recommenderAccountId;
      if (waiting && invitation.recommenderAccountId) {
        finalRecommenderId = await this.placement.placeWaitingPerson(
          tx,
          orgSchema,
          newId,
          waiting,
          invitation.recommenderAccountId,
          meta,
        );
        await tx
          .update(importWaiting)
          .set({ consumedAt: now, consumedAccountId: newId })
          .where(eq(importWaiting.id, waiting.id));
      }
      if (!isPlatinum) {
        await this.placement.applyPending(
          tx,
          orgSchema,
          { id: newId, number: partnerNumber, country },
          meta,
        );
      }

      const moved = await linkContactToAccount(
        tx,
        this.audit,
        {
          accountId: newId,
          email: input.email,
          sponsorAccountId: finalRecommenderId,
          contactId: invitation.contactId,
        },
        meta,
      );
      // Their departure note is already written by the link itself.
      if (moved) await this.moves.email(tx, moved);

      await this.audit.record(tx, {
        actorAccountId: newId,
        action: 'account.register',
        objectType: 'account',
        objectId: newId,
        subjectAccountId: newId,
        after: {
          orgSchema,
          role,
          state: 'PENDING_ACTIVATION',
          recommenderId: finalRecommenderId,
          invitedById: invitation.inviterAccountId,
          invitationId: invitation.id,
        },
        meta,
      });
      if (isPlatinum) {
        await this.audit.record(tx, {
          actorAccountId: invitation.inviterAccountId,
          action: 'organization.create',
          objectType: 'org_schema',
          objectId: orgSchema,
          subjectAccountId: newId,
          after: { name: orgSchema, rootAccountId: newId },
          meta,
        });
      }
      return newId;
    });

    const session = await this.sessions.create(accountId, meta, now);
    const auth = await this.actors.load(accountId);
    // Not reachable: the account and its Partner row were just committed.
    if (!auth) throw new Error('Registered account cannot be loaded');
    return { auth, token: session.token, expiresAt: session.expiresAt };
  }
}
