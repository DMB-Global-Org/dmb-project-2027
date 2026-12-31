import { Inject, Injectable } from '@nestjs/common';
import { asc, desc, eq, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext, RequestMeta } from '../auth/auth.types.js';
import { can } from '../authz/can.js';
import { appError } from '../common/graphql-error.js';
import { SUPPORTED_LOCALES } from '../common/locales.js';
import { DB, type Database } from '../db/database.tokens.js';
import {
  appSettings,
  CONSENT_TEXT_KINDS,
  consentTexts,
  interests,
  type ConsentTextKind,
} from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import type {
  ConsentTextModel,
  ContactSettings,
  InterestModel,
} from './contact-settings.models.js';
import type { DataController } from './contact-settings.schemas.js';

export const DATA_CONTROLLER_KEY = 'data_controller';

/** Without these a person cannot be told who keeps their data and why. */
const REQUIRED_TEXTS = CONSENT_TEXT_KINDS;

type TextRow = typeof consentTexts.$inferSelect;

const toText = (row: TextRow): ConsentTextModel => ({
  id: row.id,
  kind: row.kind,
  version: row.version,
  content: SUPPORTED_LOCALES.map((locale) => ({
    locale,
    text: row.content[locale] ?? '',
  })),
  createdAt: row.createdAt,
});

const toInterest = (row: typeof interests.$inferSelect): InterestModel => ({
  id: row.id,
  name: row.name,
  active: row.deactivatedAt === null,
});

const CARETAKER_EMAILS_KEY = 'caretaker_emails';

export interface CaretakerEmails {
  previous: boolean;
  next: boolean;
  person: boolean;
}

@Injectable()
export class ContactSettingsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tx: TxRunner,
    private readonly audit: AuditService,
  ) {}

  private assertMayManage(auth: AuthContext): void {
    const decision = can(auth.actor, { action: 'MANAGE_CONTACT_SETTINGS' });
    if (!decision.allowed) {
      throw appError('FORBIDDEN', { reason: decision.reason });
    }
  }

  async settings(auth: AuthContext): Promise<ContactSettings> {
    this.assertMayManage(auth);
    const controller = await this.controller(this.db);
    const texts = await this.currentTexts();
    const published = new Set(texts.map((t) => t.kind));
    const rows = await this.db
      .select()
      .from(interests)
      .orderBy(asc(interests.position), asc(interests.name));
    return {
      controller,
      caretakerEmails: await this.caretakerEmails(this.db),
      consentTexts: texts,
      interests: rows.map(toInterest),
      missing: [
        ...(controller ? [] : ['CONTROLLER']),
        ...REQUIRED_TEXTS.filter((kind) => !published.has(kind)),
      ],
    };
  }

  /** The newest version of each published text. */
  async currentTexts(): Promise<ConsentTextModel[]> {
    const rows = await this.db
      .selectDistinctOn([consentTexts.kind])
      .from(consentTexts)
      .orderBy(consentTexts.kind, desc(consentTexts.version));
    return rows.map(toText);
  }

  /** Who gets an e-mail when a person's care Partner changes (decision 149). */
  async caretakerEmails(executor: Database | Tx): Promise<CaretakerEmails> {
    const [row] = await executor
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, CARETAKER_EMAILS_KEY));
    return row
      ? (row.value as CaretakerEmails)
      : { previous: false, next: true, person: false };
  }

  async saveCaretakerEmails(
    auth: AuthContext,
    value: CaretakerEmails,
    meta: RequestMeta,
  ): Promise<void> {
    this.assertMayManage(auth);
    await this.tx.run(async (tx) => {
      const before = await this.caretakerEmails(tx);
      await tx
        .insert(appSettings)
        .values({
          key: CARETAKER_EMAILS_KEY,
          value,
          updatedByAccountId: auth.accountId,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: {
            value,
            updatedByAccountId: auth.accountId,
            updatedAt: new Date(),
          },
        });
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'settings.caretaker_emails.update',
        objectType: 'app_setting',
        objectId: CARETAKER_EMAILS_KEY,
        before,
        after: value,
        meta,
      });
    });
  }

  async controller(executor: Database | Tx): Promise<DataController | null> {
    const [row] = await executor
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, DATA_CONTROLLER_KEY));
    return row ? (row.value as DataController) : null;
  }

  async saveController(
    auth: AuthContext,
    value: DataController,
    meta: RequestMeta,
  ): Promise<void> {
    this.assertMayManage(auth);
    await this.tx.run(async (tx) => {
      const before = await this.controller(tx);
      await tx
        .insert(appSettings)
        .values({
          key: DATA_CONTROLLER_KEY,
          value,
          updatedByAccountId: auth.accountId,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: {
            value,
            updatedByAccountId: auth.accountId,
            updatedAt: new Date(),
          },
        });
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'settings.data_controller.update',
        objectType: 'app_setting',
        objectId: DATA_CONTROLLER_KEY,
        before,
        after: value,
        meta,
      });
    });
  }

  /**
   * Publishes a new version; earlier ones stay, because consents point at
   * them (decision 138). Publishing the current wording again changes nothing.
   */
  async publishText(
    auth: AuthContext,
    kind: ConsentTextKind,
    content: Record<string, string>,
    meta: RequestMeta,
  ): Promise<ConsentTextModel> {
    this.assertMayManage(auth);
    return this.tx.run(async (tx) => {
      // Two publications of one text must not pick the same number.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`consent_text:${kind}`}))`,
      );
      const [current] = await tx
        .select()
        .from(consentTexts)
        .where(eq(consentTexts.kind, kind))
        .orderBy(desc(consentTexts.version))
        .limit(1);
      if (
        current &&
        SUPPORTED_LOCALES.every((l) => current.content[l] === content[l])
      ) {
        return toText(current);
      }
      const [row] = await tx
        .insert(consentTexts)
        .values({
          kind,
          version: (current?.version ?? 0) + 1,
          content,
          createdByAccountId: auth.accountId,
        })
        .returning();
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'settings.consent_text.publish',
        objectType: 'consent_text',
        objectId: row!.id,
        // The wording itself is kept, version by version, in its table.
        after: { kind, version: row!.version },
        meta,
      });
      return toText(row!);
    });
  }

  /** Adds an item at the end of the catalog, or renames/switches one (148). */
  async saveInterest(
    auth: AuthContext,
    input: { id: string | null; name: string; active: boolean },
    meta: RequestMeta,
  ): Promise<InterestModel> {
    this.assertMayManage(auth);
    return this.tx.run(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('interests'))`,
      );
      const rows = await tx.select().from(interests);
      const current = input.id ? rows.find((r) => r.id === input.id) : null;
      if (input.id && !current) throw appError('NOT_FOUND');
      const name = input.name.toLowerCase();
      if (rows.some((r) => r !== current && r.name.toLowerCase() === name)) {
        throw appError('NAME_TAKEN', { field: 'name' });
      }

      const deactivatedAt = input.active
        ? null
        : (current?.deactivatedAt ?? new Date());
      const [row] = current
        ? await tx
            .update(interests)
            .set({ name: input.name, deactivatedAt })
            .where(eq(interests.id, current.id))
            .returning()
        : await tx
            .insert(interests)
            .values({
              name: input.name,
              position: Math.max(0, ...rows.map((r) => r.position)) + 1,
              deactivatedAt,
            })
            .returning();
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: current ? 'settings.interest.update' : 'settings.interest.add',
        objectType: 'interest',
        objectId: row!.id,
        before: current
          ? { name: current.name, active: current.deactivatedAt === null }
          : null,
        after: { name: row!.name, active: row!.deactivatedAt === null },
        meta,
      });
      return toInterest(row!);
    });
  }
}
