import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext, RequestMeta } from '../auth/auth.types.js';
import { hashSessionToken as hashToken } from '../auth/session.service.js';
import { can } from '../authz/can.js';
import { appError } from '../common/graphql-error.js';
import { SUPPORTED_LOCALES, type Locale } from '../common/locales.js';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../db/database.tokens.js';
import {
  contactEmailTokens,
  contacts,
  MESSAGE_KINDS,
  messageTexts,
  type CaretakerChange,
  notifications,
  type MessageContent,
  type MessageKind,
} from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import { OutboxService } from '../mail/outbox.service.js';
import { renderContactMessage } from '../mail/templates/contact-message.js';
import { resolveLocale } from '../mail/templates/index.js';
import type { MessagePreview, MessageText } from './contact-message.models.js';
import { ContactSettingsService } from './contact-settings.service.js';
import {
  DEFAULT_MESSAGES,
  PLACEHOLDERS,
  REQUIRED_PLACEHOLDERS,
} from './message-defaults.js';
import { partnerName } from './partner-name.js';

const LINK_DAYS = 30;

/** What a person typed must not put an address into an e-mail of ours. */
const plainName = (name: string) =>
  /https?:|www\.|\/\/|@/i.test(name) ? '' : name;

interface Recipient {
  id: string;
  email: string;
  firstName: string | null;
  locale: string;
}

/** The e-mails a contact gets (decisions 136, 137 and 146). */
@Injectable()
export class ContactMailService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tx: TxRunner,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly settings: ContactSettingsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Queues the thank-you with its link, or the notice after a quick entry, in
   * the transaction that saved the person.
   */
  async send(
    tx: Tx,
    kind: MessageKind,
    contact: Recipient,
    caretakerId: string | null,
    /** The ACCESS message that also moves the record to this address. */
    newAddress = false,
    /** For CARETAKER_CHANGE; `caretakerId` then names the new Partner. */
    change?: CaretakerChange,
  ): Promise<void> {
    const controller = await this.settings.controller(tx);
    if (!controller) return;
    const values: Record<string, string> = {
      firstName: plainName(contact.firstName ?? ''),
      partnerName: caretakerId ? await partnerName(tx, caretakerId) : '',
      company: controller.name,
      companyEmail: controller.email,
    };
    const locale = resolveLocale(contact.locale);
    values.myData = this.url(`/my?lang=${locale}`);
    if (kind !== 'CARETAKER_CHANGED') {
      await this.link(tx, kind, contact, values, locale, newAddress, change);
    }
    const content = (await this.current(tx, kind)).content[locale]!;
    await this.outbox.enqueue(tx, {
      type: 'contactMessage',
      recipientEmail: contact.email,
      locale,
      payload: { ...content, values },
    });
  }

  /** Puts a new link into `values` for the messages that carry one. */
  private async link(
    tx: Tx,
    kind: MessageKind,
    contact: Recipient,
    values: Record<string, string>,
    locale: string,
    newAddress: boolean,
    change?: CaretakerChange,
  ): Promise<void> {
    const token = randomToken();
    const purpose = change
      ? 'CARETAKER'
      : kind !== 'ACCESS'
        ? 'CONFIRM'
        : newAddress
          ? 'EMAIL'
          : 'ACCESS';
    await tx.insert(contactEmailTokens).values({
      tokenHash: hashToken(token),
      contactId: contact.id,
      email: contact.email,
      purpose,
      change,
    });
    // The page opens in the language of the e-mail.
    const page =
      kind === 'ACCESS' ? 'my' : change ? 'change-partner' : 'confirm';
    values.link = this.url(`/${page}/${token}?lang=${locale}`);
  }

  /** Forgets the address of a removed person, sent or still waiting. */
  async forget(tx: Tx, email: string): Promise<void> {
    await tx
      .update(notifications)
      .set({
        recipientEmail: 'removed',
        payload: null,
        status: sql`case when ${notifications.status} = 'PENDING' then 'FAILED' else ${notifications.status} end`,
      })
      .where(
        and(
          eq(notifications.type, 'contactMessage'),
          eq(notifications.recipientEmail, email),
        ),
      );
  }

  /** The click in the e-mail; false for a link that no longer works. */
  async confirm(token: string, meta: RequestMeta): Promise<boolean> {
    return this.tx.run(async (tx) => {
      const [link] = await tx
        .select()
        .from(contactEmailTokens)
        .where(eq(contactEmailTokens.tokenHash, hashToken(token)));
      const limit = Date.now() - LINK_DAYS * 24 * 60 * 60 * 1000;
      if (link?.purpose !== 'CONFIRM' || link.createdAt.getTime() < limit) {
        return false;
      }
      const [contact] = await tx
        .select()
        .from(contacts)
        .where(eq(contacts.id, link.contactId))
        .for('update');
      if (!contact || contact.email !== link.email) return false;
      // Opening the link again says the same thing.
      if (contact.confirmedAt) return true;
      await tx
        .update(contacts)
        .set({ confirmedAt: new Date() })
        .where(eq(contacts.id, contact.id));
      await this.audit.record(tx, {
        actorAccountId: null,
        action: 'contact.confirm',
        objectType: 'contact',
        objectId: contact.id,
        contactId: contact.id,
        meta,
      });
      return true;
    });
  }

  async texts(auth: AuthContext): Promise<MessageText[]> {
    this.assertMayManage(auth);
    const texts: MessageText[] = [];
    for (const kind of MESSAGE_KINDS) texts.push(await this.view(kind));
    return texts;
  }

  /** A new version; the current wording saved again changes nothing. */
  async save(
    auth: AuthContext,
    kind: MessageKind,
    content: Record<string, MessageContent>,
    meta: RequestMeta,
  ): Promise<MessageText> {
    this.assertMayManage(auth);
    for (const locale of SUPPORTED_LOCALES) {
      this.assertPlaceholders(kind, locale, content[locale]!);
    }
    await this.tx.run(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`message_text:${kind}`}))`,
      );
      const current = await this.current(tx, kind);
      const same = SUPPORTED_LOCALES.every(
        (l) =>
          current.content[l]?.subject === content[l]!.subject &&
          current.content[l]?.body === content[l]!.body,
      );
      if (same) return;
      const [row] = await tx
        .insert(messageTexts)
        .values({
          kind,
          version: current.version + 1,
          content,
          createdByAccountId: auth.accountId,
        })
        .returning();
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'settings.message_text.publish',
        objectType: 'message_text',
        objectId: row!.id,
        after: { kind, version: row!.version },
        meta,
      });
    });
    return this.view(kind);
  }

  /** The draft filled with made-up values, as a recipient would see it. */
  preview(
    auth: AuthContext,
    kind: MessageKind,
    locale: Locale,
    content: MessageContent,
  ): Promise<MessagePreview> {
    this.assertMayManage(auth);
    this.assertPlaceholders(kind, locale, content);
    return this.sample(kind).then((values) => {
      const { subject, text } = renderContactMessage({ ...content, values });
      return { subject, text };
    });
  }

  /** Sends the draft to the SuperAdministrator's own address only. */
  async sendTest(
    auth: AuthContext,
    kind: MessageKind,
    locale: Locale,
    content: MessageContent,
    meta: RequestMeta,
  ): Promise<void> {
    this.assertMayManage(auth);
    this.assertPlaceholders(kind, locale, content);
    const values = await this.sample(kind);
    await this.tx.run(async (tx) => {
      await this.outbox.enqueue(tx, {
        type: 'contactMessage',
        recipientEmail: auth.email,
        locale,
        payload: { ...content, values },
      });
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'settings.message_text.test',
        objectType: 'message_text',
        objectId: kind,
        meta,
      });
    });
  }

  private async sample(kind: MessageKind): Promise<Record<string, string>> {
    const controller = await this.settings.controller(this.db);
    return {
      firstName: 'Anna',
      partnerName: 'Jan Kowalski',
      company: controller?.name ?? 'dMb Global',
      companyEmail: controller?.email ?? 'privacy@example.com',
      myData: this.url('/my'),
      link: this.url(
        kind === 'ACCESS'
          ? '/my/test'
          : kind === 'CARETAKER_CHANGE'
            ? '/change-partner/test'
            : '/confirm/test',
      ),
    };
  }

  private assertPlaceholders(
    kind: MessageKind,
    locale: string,
    { subject, body }: MessageContent,
  ): void {
    const used = [...`${subject}\n${body}`.matchAll(/\{(\w*)\}/g)].map(
      (m) => m[1]!,
    );
    const unknown = used.some((key) => !PLACEHOLDERS[kind].includes(key));
    const missing = REQUIRED_PLACEHOLDERS[kind].some(
      (key) => !body.includes(`{${key}}`),
    );
    if (unknown || missing) {
      throw appError('MESSAGE_PLACEHOLDERS', { field: locale });
    }
  }

  private async current(
    executor: Database | Tx,
    kind: MessageKind,
  ): Promise<{
    version: number;
    content: Record<string, MessageContent>;
    createdAt: Date | null;
  }> {
    const [row] = await executor
      .select()
      .from(messageTexts)
      .where(eq(messageTexts.kind, kind))
      .orderBy(desc(messageTexts.version))
      .limit(1);
    return (
      row ?? { version: 0, content: DEFAULT_MESSAGES[kind], createdAt: null }
    );
  }

  private async view(kind: MessageKind): Promise<MessageText> {
    const current = await this.current(this.db, kind);
    return {
      kind,
      version: current.version,
      createdAt: current.createdAt,
      placeholders: [...PLACEHOLDERS[kind]],
      required: [...REQUIRED_PLACEHOLDERS[kind]],
      content: SUPPORTED_LOCALES.map((locale) => ({
        locale,
        ...current.content[locale]!,
      })),
    };
  }

  private url(path: string): string {
    return `${this.config.get('APP_BASE_URL', { infer: true })}${path}`;
  }

  private assertMayManage(auth: AuthContext): void {
    const decision = can(auth.actor, { action: 'MANAGE_CONTACT_SETTINGS' });
    if (!decision.allowed) {
      throw appError('FORBIDDEN', { reason: decision.reason });
    }
  }
}

const randomToken = () => randomBytes(32).toString('base64url');
