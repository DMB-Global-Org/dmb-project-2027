import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { AuthService } from '../auth/auth.service.js';
import type {
  AuthContext,
  GuestSession,
  RequestMeta,
} from '../auth/auth.types.js';
import { LOGIN_LIMITS, LoginThrottle } from '../auth/login-throttle.js';
import { SessionService } from '../auth/session.service.js';
import { appError } from '../common/graphql-error.js';
import { ContactFormService } from '../contacts/contact-form.service.js';
import { TxRunner } from '../db/tx-runner.js';
import {
  PasskeyService,
  type PasskeyProof,
  type PasskeyRequest,
} from '../mfa/passkey.service.js';
import type { GuestMode } from './guest.models.js';

/**
 * Guest mode (decision 136): the Partner's session is locked on the server, so
 * whoever holds the phone reaches the form and nothing else.
 */
@Injectable()
export class GuestService {
  constructor(
    private readonly tx: TxRunner,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly passkeys: PasskeyService,
    private readonly form: ContactFormService,
    private readonly throttle: LoginThrottle,
  ) {}

  async start(
    auth: AuthContext,
    token: string,
    meta: RequestMeta,
  ): Promise<void> {
    const blocked = await this.form.blockedReason(auth);
    if (blocked) throw appError('FORBIDDEN', { reason: blocked });
    await this.switch(auth, token, true, meta);
  }

  async view(guest: GuestSession): Promise<GuestMode> {
    const { accountId } = guest.auth;
    return {
      form: await this.form.pageFor(accountId),
      passkey: (await this.passkeys.count(accountId)) > 0,
    };
  }

  /** A challenge any key of this site may answer; `unlock` checks whose. */
  passkeyOptions(now = new Date()): Promise<PasskeyRequest> {
    return this.passkeys.startLogin(now);
  }

  /** Back to the Partner: their password or their own passkey. */
  async unlock(
    guest: GuestSession,
    proof: { password: string } | { passkey: PasskeyProof },
    meta: RequestMeta,
    now = new Date(),
  ): Promise<void> {
    if ('password' in proof) {
      // Throttled like a sign in, by the same counters.
      await this.auth.checkPassword(
        guest.auth.email,
        proof.password,
        meta,
        now,
      );
    } else {
      const key = `unlock:${guest.auth.accountId}`;
      if (this.throttle.isBlocked(key, LOGIN_LIMITS.perEmail, now.getTime())) {
        throw appError('TOO_MANY_ATTEMPTS');
      }
      // LOGIN demands that the key checks the person, which is what matters here.
      const owner = await this.tx.run((tx) =>
        this.passkeys.verify(tx, proof.passkey, { purpose: 'LOGIN' }, now),
      );
      if (owner !== guest.auth.accountId) {
        this.throttle.recordFailure(key, now.getTime());
        throw appError('PASSKEY_FAILED');
      }
      this.throttle.reset(key);
    }
    await this.switch(guest.auth, guest.token, false, meta);
  }

  /** For someone who cannot unlock: signs out, which opens nothing. */
  async end(guest: GuestSession): Promise<void> {
    await this.auth.logout(guest.token);
  }

  private async switch(
    auth: AuthContext,
    token: string,
    guest: boolean,
    meta: RequestMeta,
  ): Promise<void> {
    await this.tx.run(async (tx) => {
      await this.sessions.setGuest(token, guest, tx);
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: guest ? 'guest_mode.start' : 'guest_mode.end',
        objectType: 'account',
        objectId: auth.accountId,
        subjectAccountId: auth.accountId,
        meta,
      });
    });
  }
}
