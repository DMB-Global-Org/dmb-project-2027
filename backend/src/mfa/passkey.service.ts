import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { and, asc, count, eq, gt, lt } from 'drizzle-orm';
import { appError } from '../common/graphql-error.js';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../db/database.tokens.js';
import {
  webauthnChallenges,
  webauthnCredentials,
} from '../db/schema/index.js';
import type { Tx } from '../db/tx-runner.js';
import { hashToken, newToken } from './mfa-codes.js';

export const PASSKEY_CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const MAX_PASSKEYS = 10;
const RP_NAME = 'dMb Global';

export type PasskeyPurpose = 'REGISTER' | 'LOGIN' | 'STEP';

/** What the browser is asked for, and the token its answer comes back with. */
export interface PasskeyRequest {
  token: string;
  /** JSON for `startRegistration` / `startAuthentication`. */
  options: string;
}

/** The browser's answer to a `PasskeyRequest`. */
export interface PasskeyProof {
  token: string;
  response: string;
}

type Executor = Database | Tx;

/** WebAuthn itself (decision 126); who may do what is decided by the caller. */
@Injectable()
export class PasskeyService {
  private readonly rpID: string;
  private readonly origin: string;

  constructor(
    @Inject(DB) private readonly db: Database,
    config: ConfigService<Env, true>,
  ) {
    this.origin = new URL(config.get('APP_BASE_URL', { infer: true })).origin;
    this.rpID =
      config.get('WEBAUTHN_RP_ID', { infer: true }) ??
      new URL(this.origin).hostname;
  }

  /** The domain the keys are bound to. */
  get relyingParty(): string {
    return this.rpID;
  }

  /** True when the key that answered belongs to no account any more. */
  async isUnknown(proof: PasskeyProof): Promise<boolean> {
    const { id } = this.parse<AuthenticationResponseJSON>(proof.response);
    const rows = await this.db
      .select({ id: webauthnCredentials.id })
      .from(webauthnCredentials)
      .where(eq(webauthnCredentials.credentialId, String(id)));
    return rows.length === 0;
  }

  list(accountId: string, executor: Executor = this.db) {
    return executor
      .select()
      .from(webauthnCredentials)
      .where(eq(webauthnCredentials.accountId, accountId))
      .orderBy(asc(webauthnCredentials.createdAt));
  }

  async count(accountId: string, executor: Executor = this.db) {
    const [row] = await executor
      .select({ n: count() })
      .from(webauthnCredentials)
      .where(eq(webauthnCredentials.accountId, accountId));
    return row?.n ?? 0;
  }

  async startRegistration(
    tx: Tx,
    accountId: string,
    email: string,
    now: Date,
  ): Promise<PasskeyRequest> {
    const existing = await this.list(accountId, tx);
    if (existing.length >= MAX_PASSKEYS) throw appError('PASSKEY_LIMIT');
    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID: this.rpID,
      userName: email,
      userID: new TextEncoder().encode(accountId),
      attestationType: 'none',
      excludeCredentials: existing.map((key) => this.descriptor(key)),
      // Discoverable and verified, so the key can sign in on its own.
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'required',
      },
      supportedAlgorithmIDs: [-7, -257],
    });
    const token = await this.remember(tx, {
      purpose: 'REGISTER',
      challenge: options.challenge,
      accountId,
      now,
    });
    return { token, options: JSON.stringify(options) };
  }

  /** Stores the new key; `PASSKEY_FAILED` when the answer does not hold. */
  async finishRegistration(
    tx: Tx,
    accountId: string,
    proof: PasskeyProof,
    name: string,
    now: Date,
  ): Promise<void> {
    const challenge = await this.take(tx, proof.token, 'REGISTER', now);
    if (!challenge || challenge.accountId !== accountId) {
      throw appError('PASSKEY_FAILED');
    }
    const result = await verifyRegistrationResponse({
      response: this.parse<RegistrationResponseJSON>(proof.response),
      expectedChallenge: challenge.challenge,
      expectedOrigin: this.origin,
      expectedRPID: this.rpID,
      requireUserVerification: true,
    }).catch(() => null);
    if (!result?.verified) throw appError('PASSKEY_FAILED');
    if ((await this.count(accountId, tx)) >= MAX_PASSKEYS) {
      throw appError('PASSKEY_LIMIT');
    }
    const { credential, credentialDeviceType, credentialBackedUp } =
      result.registrationInfo;
    const stored = await tx
      .insert(webauthnCredentials)
      .values({
        accountId,
        credentialId: credential.id,
        publicKey: credential.publicKey,
        counter: credential.counter,
        transports: credential.transports ?? [],
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        name,
        createdAt: now,
      })
      .onConflictDoNothing()
      .returning({ id: webauthnCredentials.id });
    if (stored.length === 0) throw appError('PASSKEY_FAILED');
  }

  /** A sign in without an e-mail: any key of this site may answer. */
  async startLogin(now: Date): Promise<PasskeyRequest> {
    const options = await generateAuthenticationOptions({
      rpID: this.rpID,
      allowCredentials: [],
      userVerification: 'required',
    });
    await this.db
      .delete(webauthnChallenges)
      .where(lt(webauthnChallenges.expiresAt, now));
    const token = await this.remember(this.db, {
      purpose: 'LOGIN',
      challenge: options.challenge,
      now,
    });
    return { token, options: JSON.stringify(options) };
  }

  /** The second step, or the confirmation of a change: one's own keys only. */
  async startStep(
    tx: Tx,
    accountId: string,
    mfaChallengeId: string,
    now: Date,
  ): Promise<PasskeyRequest> {
    const keys = await this.list(accountId, tx);
    if (keys.length === 0) throw appError('PASSKEY_FAILED');
    const options = await generateAuthenticationOptions({
      rpID: this.rpID,
      allowCredentials: keys.map((key) => this.descriptor(key)),
      userVerification: 'preferred',
    });
    const token = await this.remember(tx, {
      purpose: 'STEP',
      challenge: options.challenge,
      accountId,
      mfaChallengeId,
      now,
    });
    return { token, options: JSON.stringify(options) };
  }

  /**
   * The account whose key signed the challenge, or null. The challenge is used
   * up either way.
   */
  async verify(
    tx: Tx,
    proof: PasskeyProof,
    expected:
      | { purpose: 'LOGIN' }
      | { purpose: 'STEP'; mfaChallengeId: string; accountId: string },
    now: Date,
  ): Promise<string | null> {
    const challenge = await this.take(tx, proof.token, expected.purpose, now);
    if (!challenge) return null;
    const response = this.parse<AuthenticationResponseJSON>(proof.response);
    const [key] = await tx
      .select()
      .from(webauthnCredentials)
      .where(eq(webauthnCredentials.credentialId, String(response.id)))
      .for('update');
    if (!key) return null;
    if (
      expected.purpose === 'STEP' &&
      (challenge.mfaChallengeId !== expected.mfaChallengeId ||
        key.accountId !== expected.accountId)
    ) {
      return null;
    }
    const result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: this.origin,
      expectedRPID: this.rpID,
      credential: {
        id: key.credentialId,
        publicKey: key.publicKey,
        counter: key.counter,
        transports: key.transports as AuthenticatorTransport[],
      },
      // Without a password the key has to check the person (PIN, fingerprint).
      requireUserVerification: expected.purpose === 'LOGIN',
    }).catch(() => null);
    if (!result?.verified) return null;
    await tx
      .update(webauthnCredentials)
      .set({
        counter: result.authenticationInfo.newCounter,
        backedUp: result.authenticationInfo.credentialBackedUp,
        lastUsedAt: now,
      })
      .where(eq(webauthnCredentials.id, key.id));
    return key.accountId;
  }

  /** False when the account has no such key. */
  async remove(tx: Tx, accountId: string, id: string): Promise<boolean> {
    const removed = await tx
      .delete(webauthnCredentials)
      .where(
        and(
          eq(webauthnCredentials.id, id),
          eq(webauthnCredentials.accountId, accountId),
        ),
      )
      .returning({ id: webauthnCredentials.id });
    return removed.length > 0;
  }

  async removeAll(tx: Tx, accountId: string): Promise<void> {
    await tx
      .delete(webauthnCredentials)
      .where(eq(webauthnCredentials.accountId, accountId));
    await tx
      .delete(webauthnChallenges)
      .where(eq(webauthnChallenges.accountId, accountId));
  }

  private descriptor(key: { credentialId: string; transports: string[] }) {
    return {
      id: key.credentialId,
      transports: key.transports as AuthenticatorTransport[],
    };
  }

  private async remember(
    executor: Executor,
    input: {
      purpose: PasskeyPurpose;
      challenge: string;
      accountId?: string;
      mfaChallengeId?: string;
      now: Date;
    },
  ): Promise<string> {
    const token = newToken();
    const { now, ...values } = input;
    await executor.insert(webauthnChallenges).values({
      ...values,
      tokenHash: hashToken(token),
      createdAt: now,
      expiresAt: new Date(now.getTime() + PASSKEY_CHALLENGE_TTL_MS),
    });
    return token;
  }

  private async take(
    tx: Tx,
    token: string,
    purpose: PasskeyPurpose,
    now: Date,
  ) {
    const [row] = await tx
      .delete(webauthnChallenges)
      .where(
        and(
          eq(webauthnChallenges.tokenHash, hashToken(token)),
          eq(webauthnChallenges.purpose, purpose),
          gt(webauthnChallenges.expiresAt, now),
        ),
      )
      .returning();
    return row;
  }

  private parse<T>(json: string): T {
    try {
      const value: unknown = JSON.parse(json);
      if (value && typeof value === 'object') return value as T;
    } catch {
      // Falls through.
    }
    throw appError('PASSKEY_FAILED');
  }
}
