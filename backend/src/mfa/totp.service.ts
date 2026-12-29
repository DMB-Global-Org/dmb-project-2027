import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq } from 'drizzle-orm';
import { toDataURL } from 'qrcode';
import { appError } from '../common/graphql-error.js';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../db/database.tokens.js';
import { totpSecrets } from '../db/schema/index.js';
import type { Tx } from '../db/tx-runner.js';
import { decryptSecret, encryptSecret, totpKey } from './totp-crypto.js';
import { newTotpSecret, totpFor, totpStep } from './totp.js';

/** How long a new app may take to send its first code. */
export const TOTP_SETUP_TTL_MS = 10 * 60 * 1000;

export interface TotpSetup {
  /** For typing into the app by hand. */
  secret: string;
  /** The QR code as an image address. */
  qrCode: string;
}

export interface TotpApp {
  /** Null for an app added before names were asked for. */
  name: string | null;
  addedAt: Date;
  lastUsedAt: Date | null;
}

/** Authenticator apps (decision 127); who may do what is decided by the caller. */
@Injectable()
export class TotpService {
  private readonly key: Buffer | null;

  constructor(
    @Inject(DB) private readonly db: Database,
    config: ConfigService<Env, true>,
  ) {
    this.key = totpKey(
      config.get('TOTP_ENCRYPTION_KEY', { infer: true }),
      config.get('NODE_ENV', { infer: true }) === 'production' ||
        config.get('RENDER', { infer: true }) === 'true',
    );
  }

  get available(): boolean {
    return this.key !== null;
  }

  /** The working app of the account, or null. */
  async find(
    accountId: string,
    executor: Database | Tx = this.db,
  ): Promise<TotpApp | null> {
    const row = await this.row(executor, accountId);
    return row?.secret && row.confirmedAt
      ? {
          name: row.name,
          addedAt: row.confirmedAt,
          lastUsedAt: row.lastUsedAt,
        }
      : null;
  }

  async startSetup(
    tx: Tx,
    accountId: string,
    email: string,
    now: Date,
  ): Promise<TotpSetup> {
    if (!this.key) throw appError('VALIDATION_FAILED');
    const secret = newTotpSecret();
    const pending = {
      pendingSecret: encryptSecret(this.key, secret, accountId),
      pendingExpiresAt: new Date(now.getTime() + TOTP_SETUP_TTL_MS),
    };
    await tx
      .insert(totpSecrets)
      .values({ accountId, ...pending })
      .onConflictDoUpdate({ target: totpSecrets.accountId, set: pending });
    return {
      secret,
      qrCode: await toDataURL(totpFor(secret, email).toString(), {
        margin: 2,
        width: 220,
      }),
    };
  }

  /**
   * The first code of a new app makes it the app of the account. `expired` when
   * there is nothing waiting, `wrong` for a code that does not match.
   */
  async confirm(
    tx: Tx,
    accountId: string,
    code: string,
    name: string,
    now: Date,
  ): Promise<'ok' | 'wrong' | 'expired'> {
    const row = await this.row(tx, accountId);
    if (
      !row?.pendingSecret ||
      !row.pendingExpiresAt ||
      row.pendingExpiresAt <= now
    ) {
      return 'expired';
    }
    const secret = this.decrypt(row.pendingSecret, accountId);
    const step = secret === null ? null : totpStep(secret, code, now);
    if (step === null) return 'wrong';
    await tx
      .update(totpSecrets)
      .set({
        secret: row.pendingSecret,
        confirmedAt: now,
        name,
        lastUsedAt: null,
        lastUsedStep: step,
        pendingSecret: null,
        pendingExpiresAt: null,
      })
      .where(eq(totpSecrets.accountId, accountId));
    return 'ok';
  }

  /** Checks a code of the working app and uses it up. */
  async verify(
    tx: Tx,
    accountId: string,
    code: string,
    now: Date,
  ): Promise<boolean> {
    const row = await this.row(tx, accountId);
    if (!row?.secret) return false;
    const secret = this.decrypt(row.secret, accountId);
    const step = secret === null ? null : totpStep(secret, code, now);
    if (step === null || step <= (row.lastUsedStep ?? -1)) return false;
    await tx
      .update(totpSecrets)
      .set({ lastUsedStep: step, lastUsedAt: now })
      .where(eq(totpSecrets.accountId, accountId));
    return true;
  }

  async remove(tx: Tx, accountId: string): Promise<void> {
    await tx.delete(totpSecrets).where(eq(totpSecrets.accountId, accountId));
  }

  private decrypt(encrypted: string, accountId: string): string | null {
    return this.key ? decryptSecret(this.key, encrypted, accountId) : null;
  }

  private async row(executor: Database | Tx, accountId: string) {
    const [row] = await executor
      .select()
      .from(totpSecrets)
      .where(eq(totpSecrets.accountId, accountId));
    return row;
  }
}
