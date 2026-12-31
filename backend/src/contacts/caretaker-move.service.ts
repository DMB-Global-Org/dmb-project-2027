import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq } from 'drizzle-orm';
import type { Env } from '../config/env.js';
import { orgTables } from '../db/org/org-tables.js';
import {
  accounts,
  contactDepartures,
  contactFormNotices,
  contacts,
} from '../db/schema/index.js';
import type { Tx } from '../db/tx-runner.js';
import { OutboxService } from '../mail/outbox.service.js';
import { resolveLocale } from '../mail/templates/index.js';
import { ContactMailService } from './contact-mail.service.js';
import { ContactSettingsService } from './contact-settings.service.js';

type Row = typeof contacts.$inferSelect;

export interface Move {
  /** The record as it was before the change. */
  row: Row;
  previous: string | null;
  next: string | null;
  /**
   * The previous Partner handed the person over or is blocked, so they get no
   * e-mail and no note.
   */
  tellPrevious: boolean;
}

/** What goes with a change of care Partner, however it came about. */
@Injectable()
export class CaretakerMoveService {
  constructor(
    private readonly settings: ContactSettingsService,
    private readonly mail: ContactMailService,
    private readonly outbox: OutboxService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** The trace for the earlier Partner and the note for the new one. */
  async record(
    tx: Tx,
    move: Move,
    notice: 'CHANGED_TO_YOU' | 'HANDED_TO_YOU',
  ): Promise<void> {
    const { row, previous, next } = move;
    if (next) {
      // Who is back is no longer somebody who left.
      await tx
        .delete(contactDepartures)
        .where(
          and(
            eq(contactDepartures.contactId, row.id),
            eq(contactDepartures.accountId, next),
          ),
        );
      await tx.insert(contactFormNotices).values({
        accountId: next,
        contactId: row.id,
        kind: notice,
        name: [row.firstName, row.lastName].filter(Boolean).join(' '),
      });
    }
    if (previous) {
      await tx.insert(contactDepartures).values({
        accountId: previous,
        contactId: row.id,
        dismissedAt: move.tellPrevious ? null : new Date(),
      });
    }
  }

  /** The e-mails the settings ask for (decision 149). */
  async email(tx: Tx, move: Move): Promise<void> {
    const { row, previous, next } = move;
    const wanted = await this.settings.caretakerEmails(tx);
    const url = `${this.config.get('APP_BASE_URL', { infer: true })}/contacts`;
    const partners = [
      { id: next, variant: 'newCaretaker', on: wanted.next },
      {
        id: previous,
        variant: 'previousCaretaker',
        on: wanted.previous && move.tellPrevious,
      },
    ] as const;
    for (const { id, variant, on } of partners) {
      if (!on || !id) continue;
      const to = await this.activePartner(tx, id);
      if (!to) continue;
      await this.outbox.enqueue(tx, {
        type: 'caretakerChanged',
        recipientEmail: to.email,
        locale: resolveLocale(to.locale),
        payload: { variant, url },
      });
    }
    if (wanted.person && row.email) {
      await this.mail.send(
        tx,
        'CARETAKER_CHANGED',
        { ...row, email: row.email },
        next,
      );
    }
  }

  /** Only activated accounts are told (decision 111). */
  private async activePartner(tx: Tx, accountId: string) {
    const [account] = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.id, accountId));
    if (!account?.orgSchema) return null;
    const { partners } = orgTables(account.orgSchema);
    const [partner] = await tx
      .select({ state: partners.state })
      .from(partners)
      .where(eq(partners.accountId, accountId));
    return partner?.state === 'ACTIVE' ? account : null;
  }
}
