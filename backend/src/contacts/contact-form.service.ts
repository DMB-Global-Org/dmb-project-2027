import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq, gte, isNull, sql } from 'drizzle-orm';
import { toDataURL } from 'qrcode';
import { AuditService } from '../audit/audit.service.js';
import { ActorService } from '../auth/actor.service.js';
import type { AuthContext, RequestMeta } from '../auth/auth.types.js';
import { can } from '../authz/can.js';
import { appError } from '../common/graphql-error.js';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../db/database.tokens.js';
import {
  accounts,
  consents,
  contactEmailTokens,
  contactFormLinks,
  contactFormNotices,
  contacts,
  partnerRuleAcceptances,
  type ConsentTextKind,
  type FormNoticeKind,
} from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import type {
  MyContactForm,
  PublicContactForm,
} from './contact-form.models.js';
import type { ContactFormData, GuestFormData } from './contact-form.schemas.js';
import type { ConsentTextModel } from './contact-settings.models.js';
import { ContactSettingsService } from './contact-settings.service.js';
import { FORM_LIMITS, FormThrottle } from './form-throttle.js';
import { caretakerLinkLimit } from './caretaker-change.service.js';
import { ContactMailService } from './contact-mail.service.js';
import { partnerName } from './partner-name.js';

/** Without these there is nothing a person could agree to. */
const FORM_TEXTS: ConsentTextKind[] = [
  'REGULATIONS',
  'DATA_NOTICE',
  'MARKETING_EMAIL',
  'MARKETING_PARTNER',
];

@Injectable()
export class ContactFormService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tx: TxRunner,
    private readonly audit: AuditService,
    private readonly actors: ActorService,
    private readonly settings: ContactSettingsService,
    private readonly throttle: FormThrottle,
    private readonly mail: ContactMailService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** The caller's code, if they have one. */
  async mine(auth: AuthContext): Promise<MyContactForm> {
    const blocked = await this.blocked(auth);
    if (blocked) return { blocked, url: null, qrCode: null };
    const [link] = await this.db
      .select()
      .from(contactFormLinks)
      .where(
        and(
          eq(contactFormLinks.accountId, auth.accountId),
          isNull(contactFormLinks.revokedAt),
        ),
      );
    return this.view(link?.code ?? null);
  }

  /** A new code; the previous one, printed or not, stops working. */
  async renew(auth: AuthContext, meta: RequestMeta): Promise<MyContactForm> {
    const blocked = await this.blocked(auth);
    if (blocked) throw appError('FORBIDDEN', { reason: blocked });
    const code = randomBytes(12).toString('base64url');
    await this.tx.run(async (tx) => {
      await this.revokeIn(tx, auth, meta);
      const [link] = await tx
        .insert(contactFormLinks)
        .values({ accountId: auth.accountId, code })
        .returning({ id: contactFormLinks.id });
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'contact_form.create',
        objectType: 'contact_form_link',
        objectId: link!.id,
        subjectAccountId: auth.accountId,
        meta,
      });
    });
    return this.view(code);
  }

  async revoke(auth: AuthContext, meta: RequestMeta): Promise<void> {
    await this.tx.run((tx) => this.revokeIn(tx, auth, meta));
  }

  /** The public page; null for a code that does not work, without saying why. */
  async open(code: string): Promise<PublicContactForm | null> {
    return this.pageFor(await this.owner(code));
  }

  /** The form of a Partner; null when there is none or it is not ready. */
  async pageFor(owner: string | null): Promise<PublicContactForm | null> {
    const controller = await this.settings.controller(this.db);
    const texts = await this.currentFormTexts();
    if (!owner || !controller || !texts) return null;
    return {
      partnerName: await partnerName(this.db, owner),
      controller,
      texts,
    };
  }

  /**
   * Saves what a person filled in. The answer is the same whether they were
   * in dMb already or not, and nothing they type replaces what is there; the
   * Partner is told instead (decision 140).
   */
  async submit(input: ContactFormData, meta: RequestMeta): Promise<void> {
    this.count(`ip:${meta.ip}`, FORM_LIMITS.perIp);
    this.count(`link:${input.code}`, FORM_LIMITS.perLink);
    await this.save(await this.owner(input.code), input, meta, 'FORM_QR');
  }

  /** The same form, filled in on the Partner's own phone. */
  async submitAsGuest(
    owner: string,
    input: GuestFormData,
    meta: RequestMeta,
  ): Promise<void> {
    // Many people share one phone at a meeting: counted per Partner only.
    this.count(`guest:${owner}`, FORM_LIMITS.perLink);
    await this.save(owner, input, meta, 'FORM_GUEST');
  }

  /** Why the caller cannot hand their phone to a guest, or null when they can. */
  blockedReason(auth: AuthContext): Promise<string | null> {
    return this.blocked(auth);
  }

  private async save(
    owner: string | null,
    input: GuestFormData,
    meta: RequestMeta,
    channel: 'FORM_QR' | 'FORM_GUEST',
  ): Promise<void> {
    const texts = await this.currentFormTexts();
    if (!owner || !texts || !(await this.settings.controller(this.db))) {
      throw appError('FORM_UNAVAILABLE');
    }
    if (!texts.every((t) => input.textIds.includes(t.id))) {
      throw appError('TEXTS_CHANGED');
    }
    const agreed = texts.filter(
      (t) =>
        t.kind === 'REGULATIONS' ||
        t.kind === 'DATA_NOTICE' ||
        (t.kind === 'MARKETING_EMAIL' && input.marketingEmail) ||
        (t.kind === 'MARKETING_PARTNER' && input.marketingPartner),
    );
    const name = `${input.firstName} ${input.lastName}`;

    await this.tx.run(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`contact:${input.email}`}))`,
      );
      const [partner] = await tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(eq(accounts.email, input.email));
      if (partner) {
        await this.notify(tx, owner, 'ALREADY_PARTNER', name, null);
        return;
      }

      const [known] = await tx
        .select()
        .from(contacts)
        .where(eq(contacts.email, input.email))
        .for('update');
      if (known) {
        // The same person at their own Partner, e.g. after a quick entry:
        // their consents are added, their data stays as it is.
        if (known.caretakerAccountId === owner && !known.confirmedAt) {
          const held = await tx
            .select({ textId: consents.textId })
            .from(consents)
            .where(eq(consents.contactId, known.id));
          const added = agreed.filter(
            (t) => !held.some((h) => h.textId === t.id),
          );
          await this.consent(tx, known.id, added, channel);
          // Only when there is something new, so repeating the form cannot
          // fill somebody's inbox.
          if (added.length > 0) {
            await this.mail.send(
              tx,
              'CONFIRMATION',
              { ...known, email: input.email, locale: input.locale },
              owner,
            );
          }
          await tx
            .update(contacts)
            .set({ ageConfirmedAt: known.ageConfirmedAt ?? new Date() })
            .where(eq(contacts.id, known.id));
          await this.record(tx, 'contact.consent', known.id, meta, {
            consents: agreed.map((t) => t.kind),
          });
        }
        // Somebody else looks after them: only the person decides, with a
        // link sent to their own address (decision 162).
        if (
          known.caretakerAccountId !== owner &&
          !known.accountId &&
          !known.anonymizedAt &&
          !(await this.offered(tx, known.id, owner))
        ) {
          await this.mail.send(
            tx,
            'CARETAKER_CHANGE',
            {
              id: known.id,
              email: input.email,
              firstName: known.firstName,
              locale: input.locale,
            },
            owner,
            false,
            {
              caretakerAccountId: owner,
              textIds: agreed.map((t) => t.id),
              channel,
            },
          );
        }
        await this.notify(tx, owner, 'ALREADY_KNOWN', name, known.id);
        return;
      }

      const [row] = await tx
        .insert(contacts)
        .values({
          firstName: input.firstName,
          lastName: input.lastName,
          email: input.email,
          phone: input.phone,
          locale: input.locale,
          caretakerAccountId: owner,
          createdByAccountId: owner,
          ageConfirmedAt: new Date(),
        })
        .returning({ id: contacts.id });
      await this.consent(tx, row!.id, agreed, channel);
      await this.mail.send(
        tx,
        'CONFIRMATION',
        {
          id: row!.id,
          email: input.email,
          firstName: input.firstName,
          locale: input.locale,
        },
        owner,
      );
      await this.record(tx, 'contact.register', row!.id, meta, {
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        phone: input.phone,
        locale: input.locale,
        consents: agreed.map((t) => t.kind),
      });
    });
  }

  /** A link that still works is not followed by another one. */
  private async offered(
    tx: Tx,
    contactId: string,
    caretakerId: string,
  ): Promise<boolean> {
    const links = await tx
      .select({ change: contactEmailTokens.change })
      .from(contactEmailTokens)
      .where(
        and(
          eq(contactEmailTokens.contactId, contactId),
          eq(contactEmailTokens.purpose, 'CARETAKER'),
          gte(contactEmailTokens.createdAt, caretakerLinkLimit()),
        ),
      );
    return links.some((l) => l.change?.caretakerAccountId === caretakerId);
  }

  private count(key: string, limit: number): void {
    if (this.throttle.isBlocked(key, limit)) {
      throw appError('TOO_MANY_ATTEMPTS');
    }
    this.throttle.recordFailure(key);
  }

  /** The guest acts for themselves: no account in the log. */
  private record(
    tx: Tx,
    action: string,
    contactId: string,
    meta: RequestMeta,
    after: unknown,
  ): Promise<void> {
    return this.audit.record(tx, {
      actorAccountId: null,
      action,
      objectType: 'contact',
      objectId: contactId,
      contactId,
      after,
      meta,
    });
  }

  private async consent(
    tx: Tx,
    contactId: string,
    texts: ConsentTextModel[],
    channel: 'FORM_QR' | 'FORM_GUEST',
  ): Promise<void> {
    if (texts.length === 0) return;
    await tx
      .insert(consents)
      .values(texts.map((t) => ({ contactId, textId: t.id, channel })));
  }

  private async notify(
    tx: Tx,
    accountId: string,
    kind: FormNoticeKind,
    name: string,
    contactId: string | null,
  ): Promise<void> {
    // Somebody else's record is not linked: the note must not open it.
    await tx
      .insert(contactFormNotices)
      .values({ accountId, kind, name, contactId });
  }

  /** The texts and who keeps the data, for a page that names no Partner. */
  async texts(): Promise<PublicContactForm | null> {
    const controller = await this.settings.controller(this.db);
    const texts = await this.currentFormTexts();
    return controller && texts ? { partnerName: '', controller, texts } : null;
  }

  /** Current versions of the form's texts, or null when one is missing. */
  private async currentFormTexts(): Promise<ConsentTextModel[] | null> {
    const current = await this.settings.currentTexts();
    const texts = current.filter((t) =>
      FORM_TEXTS.includes(t.kind as ConsentTextKind),
    );
    return texts.length === FORM_TEXTS.length ? texts : null;
  }

  /** Whose working code this is: a revoked one or a blocked account is none. */
  private async owner(code: string): Promise<string | null> {
    const [link] = await this.db
      .select()
      .from(contactFormLinks)
      .where(
        and(
          eq(contactFormLinks.code, code),
          isNull(contactFormLinks.revokedAt),
        ),
      );
    if (!link) return null;
    const auth = await this.actors.load(link.accountId);
    return auth?.actor.state === 'ACTIVE' ? link.accountId : null;
  }

  /** Why the caller cannot have a code, or null when they can. */
  private async blocked(auth: AuthContext): Promise<string | null> {
    const texts = await this.settings.currentTexts();
    const rules = texts.find((t) => t.kind === 'PARTNER_RULES');
    const [accepted] = rules
      ? await this.db
          .select()
          .from(partnerRuleAcceptances)
          .where(
            and(
              eq(partnerRuleAcceptances.accountId, auth.accountId),
              eq(partnerRuleAcceptances.textId, rules.id),
            ),
          )
      : [];
    const decision = can(auth.actor, {
      action: 'CONTACT_CREATE',
      rulesAccepted: accepted !== undefined,
    });
    if (!decision.allowed) return decision.reason;
    const ready =
      (await this.settings.controller(this.db)) &&
      (await this.currentFormTexts());
    return ready ? null : 'form_not_ready';
  }

  private async revokeIn(
    tx: Tx,
    auth: AuthContext,
    meta: RequestMeta,
  ): Promise<void> {
    // Only ever the caller's own code.
    const revoked = await tx
      .update(contactFormLinks)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(contactFormLinks.accountId, auth.accountId),
          isNull(contactFormLinks.revokedAt),
        ),
      )
      .returning({ id: contactFormLinks.id });
    for (const link of revoked) {
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'contact_form.revoke',
        objectType: 'contact_form_link',
        objectId: link.id,
        subjectAccountId: auth.accountId,
        meta,
      });
    }
  }

  private async view(code: string | null): Promise<MyContactForm> {
    if (!code) return { blocked: null, url: null, qrCode: null };
    const url = `${this.config.get('APP_BASE_URL', { infer: true })}/join/${code}`;
    return {
      blocked: null,
      url,
      qrCode: await toDataURL(url, { width: 1024, margin: 2 }),
    };
  }
}
