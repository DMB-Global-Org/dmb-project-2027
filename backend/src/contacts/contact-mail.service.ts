import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../auth/auth.types.js';
import { hashSessionToken as hashToken } from '../auth/session.service.js';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../db/database.tokens.js';
import {
  contactEmailTokens,
  contacts,
  messageTexts,
  type CaretakerChange,
  notifications,
  type MessageContent,
  type MessageKind,
} from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import { OutboxService } from '../mail/outbox.service.js';
import { resolveLocale } from '../mail/templates/index.js';
import { ContactSettingsService } from './contact-settings.service.js';
import { DEFAULT_MESSAGES } from './message-defaults.js';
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

  async current(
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

  private url(path: string): string {
    return `${this.config.get('APP_BASE_URL', { infer: true })}${path}`;
  }
}

const randomToken = () => randomBytes(32).toString('base64url');
