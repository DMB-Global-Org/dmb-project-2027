import {
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, isNull, lt } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import type { Env } from '../config/env.js';
import { contacts } from '../db/schema/index.js';
import { TxRunner } from '../db/tx-runner.js';
import { removeContact } from './anonymize.js';
import { ContactMailService } from './contact-mail.service.js';
import { removalCutoff } from './retention-rules.js';

const BATCH = 50;
const HOUR_MS = 60 * 60 * 1000;
/** A sleeping host may not stay up for an hour, so also soon after start. */
const FIRST_RUN_MS = 60 * 1000;

/** Removes entries left unconfirmed for too long (decision 139). */
@Injectable()
export class ContactRetentionService
  implements OnModuleInit, OnApplicationShutdown
{
  private readonly logger = new Logger(ContactRetentionService.name);
  private timers: NodeJS.Timeout[] = [];
  private running: Promise<unknown> | undefined;

  constructor(
    private readonly tx: TxRunner,
    private readonly audit: AuditService,
    private readonly mail: ContactMailService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onModuleInit(): void {
    // Tests call `runOnce` themselves.
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return;
    this.timers = [
      setTimeout(() => void this.tick(), FIRST_RUN_MS),
      setInterval(() => void this.tick(), HOUR_MS),
    ];
    for (const timer of this.timers) timer.unref();
  }

  async onApplicationShutdown(): Promise<void> {
    this.timers.forEach(clearTimeout);
    await this.running;
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = this.runOnce().catch((error: unknown) =>
      this.logger.error(`Contact retention failed: ${String(error)}`),
    );
    try {
      await this.running;
    } finally {
      this.running = undefined;
    }
  }

  /** Returns how many entries were removed. */
  async runOnce(now = new Date()): Promise<number> {
    let total = 0;
    let removed;
    do {
      removed = await this.batch(now);
      total += removed;
    } while (removed === BATCH);
    if (total > 0) this.logger.log(`Removed ${total} unconfirmed contacts`);
    return total;
  }

  private batch(now: Date): Promise<number> {
    return this.tx.run(async (tx) => {
      // SKIP LOCKED: several instances, or somebody editing the card.
      const due = await tx
        .select({ id: contacts.id, email: contacts.email })
        .from(contacts)
        .where(
          and(
            isNull(contacts.confirmedAt),
            isNull(contacts.accountId),
            isNull(contacts.anonymizedAt),
            lt(contacts.createdAt, removalCutoff(now)),
          ),
        )
        .limit(BATCH)
        .for('update', { skipLocked: true });
      for (const row of due) {
        await this.audit.record(tx, {
          actorAccountId: null,
          action: 'contact.retention.delete',
          objectType: 'contact',
          objectId: row.id,
          contactId: row.id,
        });
        if (row.email) await this.mail.forget(tx, row.email);
        await removeContact(tx, row.id);
      }
      return due.length;
    });
  }
}
