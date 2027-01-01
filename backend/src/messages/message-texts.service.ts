import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { desc, eq, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext, RequestMeta } from '../auth/auth.types.js';
import { can } from '../authz/can.js';
import { appError } from '../common/graphql-error.js';
import { SUPPORTED_LOCALES, type Locale } from '../common/locales.js';
import type { Env } from '../config/env.js';
import { ContactMailService } from '../contacts/contact-mail.service.js';
import type {
  MessagePreview,
  MessageText,
} from '../contacts/contact-message.models.js';
import { ContactSettingsService } from '../contacts/contact-settings.service.js';
import {
  DEFAULT_MESSAGES,
  PLACEHOLDERS,
  REQUIRED_PLACEHOLDERS,
} from '../contacts/message-defaults.js';
import { DB, type Database } from '../db/database.tokens.js';
import {
  MESSAGE_KINDS,
  messageTexts,
  SYSTEM_MESSAGE_KINDS,
  type AnyMessageKind,
  type MessageContent,
  type MessageKind,
  type SystemMessageKind,
} from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import { OutboxService } from '../mail/outbox.service.js';
import { renderContactMessage } from '../mail/templates/contact-message.js';
import { formatDeadline } from '../mail/templates/html.js';
import { SYSTEM_MESSAGES } from '../mail/templates/system-messages.js';
import { renderSystemMessage } from '../mail/templates/system.js';

const isContactKind = (kind: AnyMessageKind): kind is MessageKind =>
  (MESSAGE_KINDS as readonly string[]).includes(kind);

const spec = (kind: AnyMessageKind) =>
  isContactKind(kind)
    ? {
        placeholders: PLACEHOLDERS[kind],
        required: REQUIRED_PLACEHOLDERS[kind],
        content: DEFAULT_MESSAGES[kind],
      }
    : SYSTEM_MESSAGES[kind];

@Injectable()
export class MessageTextsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tx: TxRunner,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly settings: ContactSettingsService,
    private readonly contactMail: ContactMailService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async texts(auth: AuthContext): Promise<MessageText[]> {
    this.assertMayManage(auth);
    const texts: MessageText[] = [];
    for (const kind of [...SYSTEM_MESSAGE_KINDS, ...MESSAGE_KINDS]) {
      texts.push(await this.view(kind));
    }
    return texts;
  }

  /** A new version; the current wording saved again changes nothing. */
  async save(
    auth: AuthContext,
    kind: AnyMessageKind,
    content: Record<string, MessageContent>,
    meta: RequestMeta,
  ): Promise<MessageText> {
    this.assertMayManage(auth);
    for (const locale of SUPPORTED_LOCALES) {
      this.assertPlaceholders(kind, locale, content[locale]!);
    }
    await this.publish(auth, kind, content, meta);
    return this.view(kind);
  }

  /** Back to the built-in wording, as a new version. */
  async reset(
    auth: AuthContext,
    kind: AnyMessageKind,
    meta: RequestMeta,
  ): Promise<MessageText> {
    this.assertMayManage(auth);
    await this.publish(auth, kind, spec(kind).content, meta);
    return this.view(kind);
  }

  /** The draft filled with made-up values, as a recipient would see it. */
  async preview(
    auth: AuthContext,
    kind: AnyMessageKind,
    locale: Locale,
    content: MessageContent,
  ): Promise<MessagePreview> {
    this.assertMayManage(auth);
    this.assertPlaceholders(kind, locale, content);
    const values = await this.sample(kind, locale);
    const { subject, text } = isContactKind(kind)
      ? renderContactMessage({ ...content, values })
      : renderSystemMessage(kind, locale, values, content);
    return { subject, text };
  }

  /** Sends the draft to the SuperAdministrator's own address only. */
  async sendTest(
    auth: AuthContext,
    kind: AnyMessageKind,
    locale: Locale,
    content: MessageContent,
    meta: RequestMeta,
  ): Promise<void> {
    this.assertMayManage(auth);
    this.assertPlaceholders(kind, locale, content);
    const values = await this.sample(kind, locale);
    await this.tx.run(async (tx) => {
      const to = { recipientEmail: auth.email, locale };
      if (isContactKind(kind)) {
        await this.outbox.enqueue(tx, {
          type: 'contactMessage',
          ...to,
          payload: { ...content, values },
        });
      } else {
        await this.outbox.enqueue(tx, {
          type: 'messageTest',
          ...to,
          payload: { kind, content, values },
        });
      }
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'settings.message_text.test',
        objectType: 'message_text',
        objectId: kind,
        meta,
      });
    });
  }

  private async publish(
    auth: AuthContext,
    kind: AnyMessageKind,
    content: Record<string, MessageContent>,
    meta: RequestMeta,
  ): Promise<void> {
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
  }

  private async current(
    executor: Database | Tx,
    kind: AnyMessageKind,
  ): Promise<{
    version: number;
    content: Record<string, MessageContent>;
    createdAt: Date | null;
  }> {
    if (isContactKind(kind)) return this.contactMail.current(executor, kind);
    const [row] = await executor
      .select()
      .from(messageTexts)
      .where(eq(messageTexts.kind, kind))
      .orderBy(desc(messageTexts.version))
      .limit(1);
    return (
      row ?? {
        version: 0,
        content: SYSTEM_MESSAGES[kind].content,
        createdAt: null,
      }
    );
  }

  private async view(kind: AnyMessageKind): Promise<MessageText> {
    const current = await this.current(this.db, kind);
    const { placeholders, required } = spec(kind);
    return {
      kind,
      version: current.version,
      createdAt: current.createdAt,
      placeholders: [...placeholders],
      required: [...required],
      content: SUPPORTED_LOCALES.map((locale) => ({
        locale,
        ...current.content[locale]!,
      })),
    };
  }

  private async sample(
    kind: AnyMessageKind,
    locale: Locale,
  ): Promise<Record<string, string>> {
    const base = this.config.get('APP_BASE_URL', { infer: true });
    if (!isContactKind(kind)) return systemSample(kind, locale, base);
    const controller = await this.settings.controller(this.db);
    const page = {
      ACCESS: '/my/test',
      CARETAKER_CHANGE: '/change-partner/test',
    }[kind as string];
    return {
      firstName: 'Anna',
      partnerName: 'Jan Kowalski',
      company: controller?.name ?? 'dMb Global',
      companyEmail: controller?.email ?? 'privacy@example.com',
      myData: `${base}/my`,
      link: `${base}${page ?? '/confirm/test'}`,
    };
  }

  private assertPlaceholders(
    kind: AnyMessageKind,
    locale: string,
    { subject, body }: MessageContent,
  ): void {
    const { placeholders, required } = spec(kind);
    const used = [...`${subject}\n${body}`.matchAll(/\{(\w*)\}/g)].map(
      (m) => m[1]!,
    );
    const unknown = used.some((key) => !placeholders.includes(key));
    const missing = required.some((key) => !body.includes(`{${key}}`));
    if (unknown || missing) {
      throw appError('MESSAGE_PLACEHOLDERS', { field: locale });
    }
  }

  private assertMayManage(auth: AuthContext): void {
    const decision = can(auth.actor, { action: 'MANAGE_MESSAGES' });
    if (!decision.allowed) {
      throw appError('FORBIDDEN', { reason: decision.reason });
    }
  }
}

const systemSample = (
  kind: SystemMessageKind,
  locale: Locale,
  base: string,
): Record<string, string> => ({
  link: `${base}/test`,
  code: '123456',
  minutes: '15',
  validUntil: formatDeadline(
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    locale,
  ),
  name: kind === 'PROFILE_COMPLETED' ? 'Anna Nowak' : 'Jan Kowalski',
});
