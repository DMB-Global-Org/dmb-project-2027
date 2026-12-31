import { Inject, Injectable } from '@nestjs/common';
import type { RequestMeta } from '../auth/auth.types.js';
import { DB, type Database } from '../db/database.tokens.js';
import { auditLog } from '../db/schema/index.js';
import type { Tx } from '../db/tx-runner.js';
import { sealEntry } from './contact-seal.js';

export interface AuditEntry {
  /** Null for operations the system starts itself. */
  actorAccountId: string | null;
  /** e.g. `invitation.create`, `account.register`. */
  action: string;
  objectType: string;
  objectId?: string | null;
  /** The account the operation concerns; decides who may see the entry. */
  subjectAccountId?: string | null;
  before?: unknown;
  after?: unknown;
  meta?: RequestMeta;
  /**
   * The Contact or Customer the entry is about. `before` and `after` (and the
   * address of a guest) are then stored encrypted with that person's key.
   */
  contactId?: string;
}

/**
 * Writes the system log (rule 9). Pass the transaction of the operation, so
 * the entry commits or rolls back together with it. Never put secrets (password
 * hashes, tokens) in `before`/`after`: the log is never deleted.
 */
@Injectable()
export class AuditService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async record(
    executor: Database | Tx = this.db,
    entry: AuditEntry,
  ): Promise<void> {
    const { contactId } = entry;
    // A request without an account comes from the person themselves.
    const guest = entry.actorAccountId === null;
    const sealed = contactId
      ? await sealEntry(executor, contactId, {
          before: entry.before ?? null,
          after: entry.after ?? null,
          ip: guest ? (entry.meta?.ip ?? null) : null,
          userAgent: guest ? (entry.meta?.userAgent ?? null) : null,
        })
      : null;
    const hideMeta = contactId !== undefined && guest;

    await executor.insert(auditLog).values({
      actorAccountId: entry.actorAccountId,
      action: entry.action,
      objectType: entry.objectType,
      objectId: entry.objectId ?? null,
      subjectAccountId: entry.subjectAccountId ?? null,
      subjectContactId: contactId ?? null,
      sealed,
      before: contactId ? null : (entry.before ?? null),
      after: contactId ? null : (entry.after ?? null),
      ip: hideMeta ? null : (entry.meta?.ip ?? null),
      userAgent: hideMeta ? null : (entry.meta?.userAgent ?? null),
    });
  }
}
