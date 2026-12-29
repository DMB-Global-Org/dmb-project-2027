import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import {
  createOrg,
  createPartner,
  createSuperAdmin,
  TEST_PASSWORD,
} from '../../test/support/fixtures.js';
import { createTestApp, errorOf, gql, type Agent } from '../../test/support/app.js';
import { createTestDb, type TestDb } from '../../test/support/test-db.js';
import {
  accounts,
  auditLog,
  notifications,
  passwordResetTokens,
} from '../db/schema/index.js';

const REQUEST = `mutation ($email: String!) { requestPasswordReset(email: $email) }`;
const PREVIEW = `query ($token: String!) { passwordReset(token: $token) { email } }`;
const RESET = `mutation ($token: String!, $password: String!, $passwordConfirmation: String!) {
  resetPassword(token: $token, password: $password, passwordConfirmation: $passwordConfirmation)
}`;
const SIGN_IN = `mutation ($email: String!, $password: String!) {
  signIn(email: $email, password: $password) { viewer { id } challenge { token } }
}`;
const VIEWER = '{ viewer { id } }';
const NEW_PASSWORD = 'a brand new password';

describe('password reset (integration)', () => {
  let app: INestApplication;
  let testDb: TestDb;
  let org: string;

  const newAgent = () => request.agent(app.getHttpServer());
  const ask = (email: string) => gql(newAgent(), REQUEST, { email });
  const save = (token: string, password = NEW_PASSWORD, again = password) =>
    gql(newAgent(), RESET, { token, password, passwordConfirmation: again });
  const signIn = (agent: Agent, email: string, password: string) =>
    gql(agent, SIGN_IN, { email, password });

  const mails = (email: string) =>
    testDb.db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.recipientEmail, email),
          eq(notifications.type, 'passwordReset'),
        ),
      )
      .orderBy(notifications.createdAt);
  const tokenFrom = async (email: string) =>
    ((await mails(email)).at(-1)!.payload as { url: string }).url
      .split('/reset/')[1]!;

  beforeAll(async () => {
    testDb = createTestDb();
    org = await createOrg(testDb);
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
    await testDb.close();
  });

  it('changes the password with the link, once, and ends every session', async () => {
    const who = await createPartner(testDb, org);
    const open = newAgent();
    await signIn(open, who.email, TEST_PASSWORD);

    expect((await ask(who.email)).data!.requestPasswordReset).toBe(true);
    const token = await tokenFrom(who.email);
    const preview = await gql(newAgent(), PREVIEW, { token });
    expect(preview.data!.passwordReset).toEqual({ email: who.email });

    expect((await save(token)).data!.resetPassword).toBe(true);
    expect((await gql(open, VIEWER)).data!.viewer).toBeNull();
    const old = await signIn(newAgent(), who.email, TEST_PASSWORD);
    expect(errorOf(old)?.code).toBe('INVALID_CREDENTIALS');
    const fresh = await signIn(newAgent(), who.email, NEW_PASSWORD);
    expect(fresh.data!.signIn.viewer.id).toBe(who.accountId);

    expect(errorOf(await save(token))?.code).toBe('PASSWORD_RESET_INVALID');
    const log = await testDb.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.objectId, who.accountId));
    expect(log.map((e) => e.action)).toEqual(
      expect.arrayContaining([
        'account.password.reset_request',
        'account.password.reset',
      ]),
    );
    expect(JSON.stringify(log)).not.toContain(token);
  });

  it('leaves two-factor authentication on', async () => {
    const who = await createPartner(testDb, org);
    await testDb.db
      .update(accounts)
      .set({ mfaEnabledAt: new Date() })
      .where(eq(accounts.id, who.accountId));
    await ask(who.email);
    await save(await tokenFrom(who.email));

    const res = await signIn(newAgent(), who.email, NEW_PASSWORD);
    expect(res.data!.signIn.viewer).toBeNull();
    expect(res.data!.signIn.challenge.token).toBeTruthy();
  });

  it('works for the SuperAdministrator', async () => {
    const admin = await createSuperAdmin(testDb);
    await ask(admin.email);
    expect((await save(await tokenFrom(admin.email))).errors).toBeUndefined();
  });

  it('answers the same for an unknown, blocked or password-less account, and sends nothing', async () => {
    const blocked = await createPartner(testDb, org, { state: 'DEACTIVATED' });
    const imported = await createPartner(testDb, org);
    await testDb.db
      .update(accounts)
      .set({ passwordHash: null })
      .where(eq(accounts.id, imported.accountId));

    for (const email of ['nobody@example.com', blocked.email, imported.email]) {
      const res = await ask(email);
      expect(res.data!.requestPasswordReset).toBe(true);
      expect(await mails(email)).toHaveLength(0);
    }
  });

  it('sends at most one link a minute and three an hour', async () => {
    const who = await createPartner(testDb, org);
    await ask(who.email);
    await ask(who.email);
    expect(await mails(who.email)).toHaveLength(1);

    // Move the earlier links back past the pause.
    const age = () =>
      testDb.db
        .update(passwordResetTokens)
        .set({ createdAt: new Date(Date.now() - 2 * 60_000) })
        .where(eq(passwordResetTokens.accountId, who.accountId));
    for (let i = 0; i < 3; i++) {
      await age();
      await ask(who.email);
    }
    expect(await mails(who.email)).toHaveLength(3);
  });

  it('keeps only the newest link working, and only for an hour', async () => {
    const who = await createPartner(testDb, org);
    await ask(who.email);
    const first = await tokenFrom(who.email);
    await testDb.db
      .update(passwordResetTokens)
      .set({ createdAt: new Date(Date.now() - 2 * 60_000) })
      .where(eq(passwordResetTokens.accountId, who.accountId));
    await ask(who.email);
    const second = await tokenFrom(who.email);
    expect(errorOf(await save(first))?.code).toBe('PASSWORD_RESET_INVALID');

    await testDb.db
      .update(passwordResetTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(passwordResetTokens.accountId, who.accountId));
    expect(errorOf(await save(second))?.code).toBe('PASSWORD_RESET_INVALID');
  });

  it('refuses a short password or a different confirmation and keeps the link', async () => {
    const who = await createPartner(testDb, org);
    await ask(who.email);
    const token = await tokenFrom(who.email);

    expect(errorOf(await save(token, 'short'))?.field).toBe('password');
    expect(errorOf(await save(token, NEW_PASSWORD, 'something else'))?.field).toBe(
      'passwordConfirmation',
    );
    expect((await save(token)).errors).toBeUndefined();
  });
});
