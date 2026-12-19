import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import {
  createTestApp,
  dispatchUntil,
  errorOf,
  gql,
} from '../../test/support/app.js';
import {
  createOrg,
  createPartner,
  uniqueEmail,
} from '../../test/support/fixtures.js';
import { createTestDb, type TestDb } from '../../test/support/test-db.js';
import { orgTables } from '../db/org/org-tables.js';
import {
  accountSetupTokens,
  accounts,
  emailVerificationCodes,
  invitations,
} from '../db/schema/index.js';
import {
  hashInvitationToken,
  newInvitationToken,
} from '../invitations/invitation-token.js';
import type { MailMessage } from '../mail/mail.types.js';

const SEND_SETUP = `mutation ($input: SendEmailCodeInput!) {
  sendSetupEmailCode(input: $input) { expiresAt resendAt } }`;
const CONFIRM_SETUP = `mutation ($input: ConfirmEmailCodeInput!) {
  confirmSetupEmailCode(input: $input) }`;
const SETUP = `mutation ($input: CompleteAccountSetupInput!) {
  completeAccountSetup(input: $input) { id email } }`;
const SEND_REGISTER = `mutation ($input: SendEmailCodeInput!) {
  sendRegistrationEmailCode(input: $input) { expiresAt resendAt } }`;
const CONFIRM_REGISTER = `mutation ($input: ConfirmEmailCodeInput!) {
  confirmRegistrationEmailCode(input: $input) }`;
const REGISTER = `mutation ($input: RegisterInput!) {
  register(input: $input) { id email } }`;
const PASSWORD = 'a long enough password';

describe('e-mail verification by a six-digit code (integration)', () => {
  let app: INestApplication;
  let testDb: TestDb;
  const mailbox: MailMessage[] = [];

  const anon = () => request(app.getHttpServer());

  beforeAll(async () => {
    testDb = createTestDb();
    app = await createTestApp({
      mailTransport: {
        send: (message) => {
          mailbox.push(message);
          return Promise.resolve();
        },
      },
    });
  });

  afterAll(async () => {
    await app.close();
    await testDb.close();
  });

  /** An imported account without a password and a link to set one. */
  async function pendingAccount(options: { locale?: string } = {}) {
    const org = await createOrg(testDb);
    const root = await createPartner(testDb, org, { role: 'PLATINUM' });
    const email = uniqueEmail();
    const [account] = await testDb.db
      .insert(accounts)
      .values({ email, orgSchema: org, locale: options.locale })
      .returning({ id: accounts.id });
    await testDb.db.insert(orgTables(org).partners).values({
      accountId: account!.id,
      state: 'PENDING_ACTIVATION',
      recommenderId: root.accountId,
    });
    const token = newInvitationToken();
    await testDb.db.insert(accountSetupTokens).values({
      accountId: account!.id,
      tokenHash: hashInvitationToken(token),
      createdByAccountId: root.accountId,
      expiresAt: new Date(Date.now() + 3_600_000),
    });
    return { accountId: account!.id, email, token };
  }

  /** The code in the last mail to `to`, once the outbox has sent it. */
  async function codeSentTo(to: string, skip = 0): Promise<string> {
    const mails = () => mailbox.filter((m) => m.to === to);
    await dispatchUntil(app, () => mails().length > skip);
    const mail = mails()[skip]!;
    const match = /(\d{3}) (\d{3})/.exec(mail.text)!;
    return match[1]! + match[2]!;
  }

  /** Lets the resend pause pass without waiting for it. */
  const letPauseEnd = (tokenHash: string) =>
    testDb.db
      .update(emailVerificationCodes)
      .set({ createdAt: new Date(Date.now() - 2 * 60_000) })
      .where(eq(emailVerificationCodes.tokenHash, tokenHash));

  describe('setting a password from a link', () => {
    it('sends the code in the language of the account, then saves the verified address', async () => {
      const { accountId, email, token } = await pendingAccount({
        locale: 'de',
      });

      const sent = await gql(anon(), SEND_SETUP, { input: { token, email } });
      expect(sent.errors).toBeUndefined();
      expect(
        new Date(sent.data!.sendSetupEmailCode.expiresAt).getTime() -
          Date.now(),
      ).toBeGreaterThan(9 * 60_000);
      const code = await codeSentTo(email);
      const mail = mailbox.find((m) => m.to === email)!;
      expect(mail.subject).toContain('Bestätigungscode');
      expect(mail.text).toContain('10 Minuten');
      expect(code).toMatch(/^\d{6}$/);

      const confirmed = await gql(anon(), CONFIRM_SETUP, {
        input: { token, email, code },
      });
      expect(confirmed.errors).toBeUndefined();

      const done = await gql(request.agent(app.getHttpServer()), SETUP, {
        input: {
          token,
          email,
          password: PASSWORD,
          passwordConfirmation: PASSWORD,
        },
      });
      expect(done.errors).toBeUndefined();
      const [row] = await testDb.db
        .select({ verifiedAt: accounts.emailVerifiedAt })
        .from(accounts)
        .where(eq(accounts.id, accountId));
      expect(row!.verifiedAt).not.toBeNull();
    });

    it('accepts the code with spaces around the digits', async () => {
      const { email, token } = await pendingAccount();
      await gql(anon(), SEND_SETUP, { input: { token, email } });
      const code = await codeSentTo(email);
      const body = await gql(anon(), CONFIRM_SETUP, {
        input: { token, email, code: ` ${code.slice(0, 3)} ${code.slice(3)} ` },
      });
      expect(body.errors).toBeUndefined();
    });

    it('refuses to save the password without a verified address', async () => {
      const { email, token } = await pendingAccount();
      const body = await gql(anon(), SETUP, {
        input: {
          token,
          email,
          password: PASSWORD,
          passwordConfirmation: PASSWORD,
        },
        skipVerification: true,
      });
      expect(errorOf(body)?.code).toBe('EMAIL_NOT_VERIFIED');
    });

    it('refuses a code that was sent but not entered', async () => {
      const { email, token } = await pendingAccount();
      await gql(anon(), SEND_SETUP, { input: { token, email } });
      const body = await gql(anon(), SETUP, {
        input: {
          token,
          email,
          password: PASSWORD,
          passwordConfirmation: PASSWORD,
        },
        skipVerification: true,
      });
      expect(errorOf(body)?.code).toBe('EMAIL_NOT_VERIFIED');
    });

    it('does not let another address ride on a verified one', async () => {
      const { email, token } = await pendingAccount();
      await gql(anon(), SEND_SETUP, { input: { token, email } });
      const code = await codeSentTo(email);
      await gql(anon(), CONFIRM_SETUP, { input: { token, email, code } });

      const body = await gql(anon(), SETUP, {
        input: {
          token,
          email: uniqueEmail(),
          password: PASSWORD,
          passwordConfirmation: PASSWORD,
        },
        skipVerification: true,
      });
      expect(errorOf(body)?.code).toBe('EMAIL_NOT_VERIFIED');
    });

    it('saves another address when the holder changed and verified it', async () => {
      const { accountId, email, token } = await pendingAccount();
      const other = uniqueEmail();
      await gql(anon(), SEND_SETUP, { input: { token, email: other } });
      const code = await codeSentTo(other);
      await gql(anon(), CONFIRM_SETUP, {
        input: { token, email: other, code },
      });

      const done = await gql(anon(), SETUP, {
        input: {
          token,
          email: other,
          password: PASSWORD,
          passwordConfirmation: PASSWORD,
        },
        skipVerification: true,
      });
      expect(done.errors).toBeUndefined();
      const [row] = await testDb.db
        .select({ email: accounts.email })
        .from(accounts)
        .where(eq(accounts.id, accountId));
      expect(row!.email).toBe(other);
      expect(row!.email).not.toBe(email);
    });

    it('does not take an address that belongs to another account', async () => {
      const { email, token } = await pendingAccount();
      const org = await createOrg(testDb);
      const taken = (await createPartner(testDb, org)).email;
      await gql(anon(), SEND_SETUP, { input: { token, email: taken } });
      const code = await codeSentTo(taken);
      await gql(anon(), CONFIRM_SETUP, {
        input: { token, email: taken, code },
      });

      const body = await gql(anon(), SETUP, {
        input: {
          token,
          email: taken,
          password: PASSWORD,
          passwordConfirmation: PASSWORD,
        },
        skipVerification: true,
      });
      expect(errorOf(body)?.code).toBe('EMAIL_TAKEN');
      const [row] = await testDb.db
        .select({ hash: accounts.passwordHash })
        .from(accounts)
        .where(eq(accounts.email, email));
      expect(row!.hash).toBeNull();
    });

    it('counts wrong codes and kills the code after five', async () => {
      const { email, token } = await pendingAccount();
      await gql(anon(), SEND_SETUP, { input: { token, email } });
      const code = await codeSentTo(email);
      const wrong = code === '000000' ? '111111' : '000000';

      const first = await gql(anon(), CONFIRM_SETUP, {
        input: { token, email, code: wrong },
      });
      expect(errorOf(first)).toMatchObject({
        code: 'EMAIL_CODE_INVALID',
        attemptsLeft: '4',
      });
      for (let i = 0; i < 3; i++) {
        await gql(anon(), CONFIRM_SETUP, {
          input: { token, email, code: wrong },
        });
      }
      const last = await gql(anon(), CONFIRM_SETUP, {
        input: { token, email, code: wrong },
      });
      expect(errorOf(last)?.code).toBe('EMAIL_CODE_EXPIRED');
      // Too late for the right one as well.
      const right = await gql(anon(), CONFIRM_SETUP, {
        input: { token, email, code },
      });
      expect(errorOf(right)?.code).toBe('EMAIL_CODE_EXPIRED');
    });

    it('rejects a code after ten minutes', async () => {
      const { email, token } = await pendingAccount();
      await gql(anon(), SEND_SETUP, { input: { token, email } });
      const code = await codeSentTo(email);
      await testDb.db
        .update(emailVerificationCodes)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(
          eq(emailVerificationCodes.tokenHash, hashInvitationToken(token)),
        );
      const body = await gql(anon(), CONFIRM_SETUP, {
        input: { token, email, code },
      });
      expect(errorOf(body)?.code).toBe('EMAIL_CODE_EXPIRED');
    });

    it('makes the previous code useless when a new one is sent', async () => {
      const { email, token } = await pendingAccount();
      await gql(anon(), SEND_SETUP, { input: { token, email } });
      const first = await codeSentTo(email);
      await letPauseEnd(hashInvitationToken(token));
      await gql(anon(), SEND_SETUP, { input: { token, email } });
      const second = await codeSentTo(email, 1);

      if (first !== second) {
        const old = await gql(anon(), CONFIRM_SETUP, {
          input: { token, email, code: first },
        });
        expect(errorOf(old)?.code).toBe('EMAIL_CODE_INVALID');
      }
      const fresh = await gql(anon(), CONFIRM_SETUP, {
        input: { token, email, code: second },
      });
      expect(fresh.errors).toBeUndefined();
    });

    it('makes the holder wait a minute between codes', async () => {
      const { email, token } = await pendingAccount();
      await gql(anon(), SEND_SETUP, { input: { token, email } });
      const again = await gql(anon(), SEND_SETUP, { input: { token, email } });
      expect(errorOf(again)?.code).toBe('EMAIL_CODE_TOO_SOON');
      expect(Number(errorOf(again)?.retryAfterSeconds)).toBeGreaterThan(0);
    });

    it('sends at most five codes an hour for one link', async () => {
      const { email, token } = await pendingAccount();
      const tokenHash = hashInvitationToken(token);
      const earlier = new Date(Date.now() - 5 * 60_000);
      await testDb.db.insert(emailVerificationCodes).values(
        Array.from({ length: 5 }, () => ({
          purpose: 'SETUP',
          tokenHash,
          email,
          codeHash: 'x',
          createdAt: earlier,
          expiresAt: earlier,
          replacedAt: earlier,
        })),
      );
      const body = await gql(anon(), SEND_SETUP, { input: { token, email } });
      expect(errorOf(body)?.code).toBe('EMAIL_CODE_LIMIT');
    });

    it('sends at most five codes an hour to one address', async () => {
      const { token } = await pendingAccount();
      const target = uniqueEmail();
      const earlier = new Date(Date.now() - 5 * 60_000);
      await testDb.db.insert(emailVerificationCodes).values(
        Array.from({ length: 5 }, () => ({
          purpose: 'SETUP',
          tokenHash: randomUUID(),
          email: target,
          codeHash: 'x',
          createdAt: earlier,
          expiresAt: earlier,
          replacedAt: earlier,
        })),
      );
      const body = await gql(anon(), SEND_SETUP, {
        input: { token, email: target },
      });
      expect(errorOf(body)?.code).toBe('EMAIL_CODE_LIMIT');
    });

    it('does not send to a link that cannot be used', async () => {
      const email = uniqueEmail();
      const send = await gql(anon(), SEND_SETUP, {
        input: { token: newInvitationToken(), email },
      });
      expect(errorOf(send)?.code).toBe('SETUP_LINK_INVALID');
      const confirm = await gql(anon(), CONFIRM_SETUP, {
        input: { token: newInvitationToken(), email, code: '123456' },
      });
      expect(errorOf(confirm)?.code).toBe('SETUP_LINK_INVALID');
    });

    it('rejects a malformed address or code', async () => {
      const { email, token } = await pendingAccount();
      const badEmail = await gql(anon(), SEND_SETUP, {
        input: { token, email: 'not an address' },
      });
      expect(errorOf(badEmail)).toMatchObject({
        code: 'VALIDATION_FAILED',
        field: 'email',
      });
      const badCode = await gql(anon(), CONFIRM_SETUP, {
        input: { token, email, code: '12ab56' },
      });
      expect(errorOf(badCode)).toMatchObject({
        code: 'VALIDATION_FAILED',
        field: 'code',
      });
    });

    it('does not keep the code in the outbox after sending', async () => {
      const { email, token } = await pendingAccount();
      await gql(anon(), SEND_SETUP, { input: { token, email } });
      await codeSentTo(email);
      const { notifications } = await import('../db/schema/index.js');
      const rows = await testDb.db
        .select({ payload: notifications.payload })
        .from(notifications)
        .where(eq(notifications.recipientEmail, email));
      expect(rows[0]!.payload).toBeNull();
    });
  });

  describe('registering from a link', () => {
    async function link() {
      const org = await createOrg(testDb);
      const root = await createPartner(testDb, org, { role: 'PLATINUM' });
      const token = newInvitationToken();
      await testDb.db.insert(invitations).values({
        tokenHash: hashInvitationToken(token),
        kind: 'PARTNER',
        inviterAccountId: root.accountId,
        recommenderAccountId: root.accountId,
        orgSchema: org,
        recipientPhone: '+48123456789',
        locale: 'en',
        expiresAt: new Date(Date.now() + 3_600_000),
      });
      return { token };
    }
    const form = (token: string, email: string) => ({
      token,
      email,
      password: PASSWORD,
      passwordConfirmation: PASSWORD,
      partnerNumber: String(Math.floor(Math.random() * 1e9) + 1e8),
    });

    it('needs the address verified, then creates a verified account', async () => {
      const { token } = await link();
      const email = uniqueEmail();

      const without = await gql(anon(), REGISTER, {
        input: form(token, email),
        skipVerification: true,
      });
      expect(errorOf(without)?.code).toBe('EMAIL_NOT_VERIFIED');

      const sent = await gql(anon(), SEND_REGISTER, {
        input: { token, email },
      });
      expect(sent.errors).toBeUndefined();
      const code = await codeSentTo(email);
      expect(mailbox.find((m) => m.to === email)!.subject).toContain(
        'verification code',
      );
      const wrong = await gql(anon(), CONFIRM_REGISTER, {
        input: { token, email, code: code === '000000' ? '111111' : '000000' },
      });
      expect(errorOf(wrong)?.code).toBe('EMAIL_CODE_INVALID');
      const right = await gql(anon(), CONFIRM_REGISTER, {
        input: { token, email, code },
      });
      expect(right.errors).toBeUndefined();

      const done = await gql(anon(), REGISTER, {
        input: form(token, email),
        skipVerification: true,
      });
      expect(done.errors).toBeUndefined();
      const [row] = await testDb.db
        .select({ verifiedAt: accounts.emailVerifiedAt })
        .from(accounts)
        .where(eq(accounts.email, email));
      expect(row!.verifiedAt).not.toBeNull();
    });

    it('does not send to a registration link that cannot be used', async () => {
      const body = await gql(anon(), SEND_REGISTER, {
        input: { token: newInvitationToken(), email: uniqueEmail() },
      });
      expect(errorOf(body)?.code).toBe('INVITATION_INVALID');
    });

    it('does not accept a code of a setup link for a registration link', async () => {
      const { token } = await link();
      const email = uniqueEmail();
      const tokenHash = hashInvitationToken(token);
      await testDb.db.insert(emailVerificationCodes).values({
        purpose: 'SETUP',
        tokenHash,
        email,
        codeHash: 'x',
        expiresAt: new Date(Date.now() + 600_000),
        verifiedAt: new Date(),
      });
      const body = await gql(anon(), REGISTER, {
        input: form(token, email),
        skipVerification: true,
      });
      expect(errorOf(body)?.code).toBe('EMAIL_NOT_VERIFIED');
    });
  });
});
