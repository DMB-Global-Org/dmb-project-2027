import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext, RequestMeta } from '../auth/auth.types.js';
import { ActorService } from '../auth/actor.service.js';
import { can } from '../authz/can.js';
import type { Decision } from '../authz/types.js';
import { appError } from '../common/graphql-error.js';
import type { Locale } from '../common/locales.js';
import { configuredCountries } from '../common/partner-countries.js';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../db/database.tokens.js';
import { orgTables } from '../db/org/org-tables.js';
import {
  accounts,
  importWaiting,
  invitations,
  type ImportWaitingRow,
  type InvitationKind,
  type InvitationRow,
} from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import { OutboxService } from '../mail/outbox.service.js';
import { OrgSchemaService } from '../org/org-schema.service.js';
import { RelationLoader } from '../structure/relation-loader.js';
import {
  hashInvitationToken,
  INVITATION_TTL_MS,
  newInvitationToken,
} from './invitation-token.js';

export interface CreateInvitationInput {
  kind: InvitationKind;
  /** PARTNER only: defaults to the inviter; a SuperAdministrator must name one. */
  recommenderId?: string;
  recipientEmail?: string;
  recipientPhone?: string;
  locale: Locale;
  /** Send the link to `recipientEmail` (needs one); otherwise the inviter shares it. */
  sendEmail: boolean;
  /** A link for a contact (decision 151). */
  contact?: { id: string; partnerNumber: string; partnerCountry: string };
}

export type InvitationStatus = 'PENDING' | 'USED' | 'EXPIRED';

export function invitationStatus(
  row: Pick<InvitationRow, 'consumedAt' | 'expiresAt'>,
  now: Date,
): InvitationStatus {
  if (row.consumedAt) return 'USED';
  return row.expiresAt.getTime() > now.getTime() ? 'PENDING' : 'EXPIRED';
}

export function assertAllowed(decision: Decision): void {
  if (!decision.allowed) {
    throw appError('FORBIDDEN', { reason: decision.reason });
  }
}

@Injectable()
export class InvitationsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tx: TxRunner,
    private readonly relations: RelationLoader,
    private readonly actors: ActorService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly config: ConfigService<Env, true>,
    private readonly orgs: OrgSchemaService,
  ) {}

  /**
   * The countries a Partner number registered with this link may come from
   * (decision 92): any configured one for a Platinum link (a new
   * organization), else the SLOS/CLOS group of the link's organization.
   */
  async partnerCountries(
    invitation: Pick<InvitationRow, 'kind' | 'orgSchema'>,
    executor: Database | Tx = this.db,
  ): Promise<string[]> {
    if (invitation.kind === 'PLATINUM' || !invitation.orgSchema) {
      return configuredCountries();
    }
    return this.orgs.countryGroup(invitation.orgSchema, executor);
  }

  /**
   * Creates a registration link. The token is returned only here; the table
   * keeps its hash, so a link cannot be shown again later.
   */
  async create(
    auth: AuthContext,
    input: CreateInvitationInput,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<{ invitation: InvitationRow; token: string; url: string }> {
    return this.tx.run(async (tx) => {
      let recommenderId: string | null = null;
      let orgSchema: string | null = null;

      if (input.kind === 'PLATINUM') {
        if (input.recommenderId) {
          throw appError('VALIDATION_FAILED', { field: 'recommenderId' });
        }
        assertAllowed(can(auth.actor, { action: 'INVITE_PLATINUM' }));
      } else {
        // Decision 69: the inviter names themselves or somebody below them.
        recommenderId =
          input.recommenderId ?? (auth.orgSchema ? auth.accountId : null);
        if (!recommenderId) {
          throw appError('VALIDATION_FAILED', { field: 'recommenderId' });
        }
        const loaded = await this.relations.inviteRecommenderFacts(
          auth,
          recommenderId,
          tx,
        );
        if (!loaded) {
          // Unknown and out-of-scope sponsors look the same: no probing of ids.
          throw appError('FORBIDDEN', {
            reason:
              auth.actor.state === 'ACTIVE'
                ? 'not_in_scope'
                : 'actor_not_active',
          });
        }
        assertAllowed(
          can(auth.actor, { action: 'INVITE', recommender: loaded.facts }),
        );
        orgSchema = loaded.orgSchema;
      }

      if (input.recipientEmail) {
        await this.assertEmailFree(tx, auth, input.recipientEmail);
        await this.supersedeOpenLinks(
          tx,
          auth.accountId,
          input.recipientEmail,
          now,
          meta,
        );
      }

      const token = newInvitationToken();
      const url = this.registrationUrl(token);
      const [invitation] = await tx
        .insert(invitations)
        .values({
          tokenHash: hashInvitationToken(token),
          kind: input.kind,
          inviterAccountId: auth.accountId,
          recommenderAccountId: recommenderId,
          orgSchema,
          recipientEmail: input.recipientEmail ?? null,
          recipientPhone: input.recipientPhone ?? null,
          contactId: input.contact?.id ?? null,
          prefillPartnerNumber: input.contact?.partnerNumber ?? null,
          prefillPartnerCountry: input.contact?.partnerCountry ?? null,
          locale: input.locale,
          // One clock for both, so the lifetime is exactly 72 hours.
          createdAt: now,
          expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
        })
        .returning();

      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'invitation.create',
        objectType: 'invitation',
        objectId: invitation!.id,
        subjectAccountId: recommenderId,
        after: {
          kind: input.kind,
          recommenderAccountId: recommenderId,
          orgSchema,
          // A contact's address and phone stay out of the plain log
          // (decision 150).
          ...(input.contact
            ? {}
            : {
                recipientEmail: input.recipientEmail ?? null,
                recipientPhone: input.recipientPhone ?? null,
              }),
          expiresAt: invitation!.expiresAt,
          emailQueued: input.sendEmail,
        },
        meta,
      });

      if (input.sendEmail) {
        // Same transaction: the e-mail exists only if the invitation does.
        await this.outbox.enqueue(tx, {
          type: 'invitation',
          recipientEmail: input.recipientEmail!,
          locale: input.locale,
          payload: {
            url,
            kind: input.kind,
            expiresAt: invitation!.expiresAt.toISOString(),
            inviterName: await this.inviterName(auth, tx),
          },
        });
      }
      return { invitation: invitation!, token, url };
    });
  }

  /**
   * Revokes a link that can still be used: it expires on the spot, so it is
   * shown as EXPIRED afterwards. Used and expired links stay as they are.
   */
  async revoke(
    auth: AuthContext,
    invitationId: string,
    meta: RequestMeta,
    now = new Date(),
  ): Promise<InvitationRow> {
    return this.tx.run(async (tx) => {
      const [row] = await tx
        .select()
        .from(invitations)
        .where(eq(invitations.id, invitationId))
        .for('update');
      if (!row) throw appError('NOT_FOUND');
      assertAllowed(
        can(auth.actor, {
          action: 'REVOKE_INVITATION',
          isInviter: row.inviterAccountId === auth.accountId,
        }),
      );
      if (row.consumedAt || row.expiresAt.getTime() <= now.getTime()) {
        throw appError('INVITATION_INVALID');
      }

      const [revoked] = await tx
        .update(invitations)
        .set({ expiresAt: now })
        .where(eq(invitations.id, row.id))
        .returning();
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'invitation.revoke',
        objectType: 'invitation',
        objectId: row.id,
        subjectAccountId: row.recommenderAccountId,
        before: { expiresAt: row.expiresAt },
        after: { expiresAt: now },
        meta,
      });
      return revoked!;
    });
  }

  /**
   * No invitation for an address that already has an account (decision 119):
   * the person could not register anyway. The answer says where to look only
   * when the account is in the inviter's reach (the same rule as the
   * structure view); otherwise it only says that the address is taken.
   */
  private async assertEmailFree(
    tx: Tx,
    auth: AuthContext,
    recipientEmail: string,
  ): Promise<void> {
    const [existing] = await tx
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.email, recipientEmail));
    if (!existing) return;

    const loaded = auth.actor.isSuperAdmin
      ? null
      : await this.relations.targetFacts(auth, existing.id, tx);
    const inReach =
      auth.actor.isSuperAdmin ||
      (loaded !== null &&
        (loaded.facts.isSelf ||
          loaded.facts.actorIsAncestor ||
          loaded.facts.actorIsAboveOrg));
    // Only what the inviter may see anyway: the id opens the account card.
    throw inReach
      ? appError('INVITE_EMAIL_IN_STRUCTURE', {
          field: 'recipientEmail',
          accountId: existing.id,
        })
      : appError('INVITE_EMAIL_REGISTERED', { field: 'recipientEmail' });
  }

  /**
   * A new link for an address replaces the inviter's own open links for that
   * address (decision 118): they expire on the spot, so only one link per
   * address stays usable. Links of other inviters and waiting-room links are
   * left alone.
   */
  private async supersedeOpenLinks(
    tx: Tx,
    inviterAccountId: string,
    recipientEmail: string,
    now: Date,
    meta: RequestMeta,
  ): Promise<void> {
    const open = await tx
      .select()
      .from(invitations)
      .where(
        and(
          eq(invitations.inviterAccountId, inviterAccountId),
          eq(invitations.recipientEmail, recipientEmail),
          isNull(invitations.waitingId),
          isNull(invitations.consumedAt),
          gt(invitations.expiresAt, now),
        ),
      )
      .for('update');
    for (const row of open) {
      await tx
        .update(invitations)
        .set({ expiresAt: now })
        .where(eq(invitations.id, row.id));
      await this.audit.record(tx, {
        actorAccountId: inviterAccountId,
        action: 'invitation.revoke',
        objectType: 'invitation',
        objectId: row.id,
        subjectAccountId: row.recommenderAccountId,
        before: { expiresAt: row.expiresAt },
        after: { expiresAt: now, reason: 'superseded' },
        meta,
      });
    }
  }

  /** The inviter's name for the e-mail; undefined when they have not given one. */
  private async inviterName(
    auth: AuthContext,
    executor: Tx,
  ): Promise<string | undefined> {
    if (!auth.orgSchema) return undefined;
    const { partners } = orgTables(auth.orgSchema);
    const [partner] = await executor
      .select({ firstName: partners.firstName, lastName: partners.lastName })
      .from(partners)
      .where(eq(partners.accountId, auth.accountId));
    const name = [partner?.firstName, partner?.lastName]
      .filter(Boolean)
      .join(' ');
    return name || undefined;
  }

  /** The waiting-room entry a link is for (decision 101), if it is one and still open. */
  async waitingEntry(
    row: Pick<InvitationRow, 'waitingId'>,
  ): Promise<ImportWaitingRow | null> {
    if (!row.waitingId) return null;
    const [entry] = await this.db
      .select()
      .from(importWaiting)
      .where(
        and(
          eq(importWaiting.id, row.waitingId),
          isNull(importWaiting.consumedAt),
          isNull(importWaiting.discardedAt),
        ),
      );
    return entry ?? null;
  }

  /** The address of the registration page for a token. */
  registrationUrl(token: string): string {
    return `${this.config.get('APP_BASE_URL', { infer: true })}/register/${token}`;
  }

  /** The invitations the account created, newest first, with their state. */
  async listOwn(auth: AuthContext): Promise<InvitationRow[]> {
    return this.db
      .select()
      .from(invitations)
      .where(eq(invitations.inviterAccountId, auth.accountId))
      .orderBy(desc(invitations.createdAt))
      .limit(100);
  }

  /**
   * The invitation behind a link, if the link can still be used: not saved yet,
   * not past 72 hours, and its inviter may still invite (decision 73: links of
   * a deactivated inviter lose validity). Null otherwise, without saying why.
   */
  async findUsable(
    token: string,
    now = new Date(),
  ): Promise<InvitationRow | null> {
    const [row] = await this.db
      .select()
      .from(invitations)
      .where(
        and(
          eq(invitations.tokenHash, hashInvitationToken(token)),
          isNull(invitations.consumedAt),
          gt(invitations.expiresAt, now),
        ),
      );
    if (!row) return null;
    if (!(await this.inviterMayInvite(row.inviterAccountId))) return null;
    return (await this.recommenderRemoved(row)) ? null : row;
  }

  /** The sponsor named in a link was taken out of the structure since (decision 86). */
  async recommenderRemoved(
    row: Pick<InvitationRow, 'recommenderAccountId' | 'orgSchema'>,
  ): Promise<boolean> {
    if (!row.recommenderAccountId || !row.orgSchema) return false;
    const { partners } = orgTables(row.orgSchema);
    const [partner] = await this.db
      .select({ removedAt: partners.removedAt })
      .from(partners)
      .where(eq(partners.accountId, row.recommenderAccountId));
    return partner?.removedAt != null;
  }

  async inviterMayInvite(inviterAccountId: string): Promise<boolean> {
    const inviter = await this.actors.load(inviterAccountId);
    return inviter?.actor.state === 'ACTIVE';
  }
}
