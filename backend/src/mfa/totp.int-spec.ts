import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import {
  createOrg,
  createPartner,
  TEST_PASSWORD,
} from '../../test/support/fixtures.js';
import { createTestApp, errorOf, gql, type Agent } from '../../test/support/app.js';
import { createTestDb, type TestDb } from '../../test/support/test-db.js';
import { auditLog, notifications, totpSecrets } from '../db/schema/index.js';
import { totpFor } from './totp.js';

const SIGN_IN = `mutation ($email: String!, $password: String!) {
  signIn(email: $email, password: $password) { viewer { id } challenge { token codeSent totp totpName emailAllowed } }
}`;
const START_ENABLE = `mutation ($password: String!) { startEnableSecondFactor(password: $password) { token } }`;
const ENABLE = `mutation ($token: String!, $code: String!) { enableSecondFactor(token: $token, code: $code) }`;
const START_CHANGE = `mutation ($password: String!) { startSecondFactorChange(password: $password) { token codeSent } }`;
const VERIFY = `mutation ($token: String!, $code: String, $totp: String) {
  verifySecondFactor(token: $token, code: $code, totp: $totp, trustDevice: false) { id }
}`;
const SETUP = `mutation ($token: String!, $code: String, $totp: String) {
  startTotpSetup(token: $token, code: $code, totp: $totp) { secret qrCode }
}`;
const CONFIRM = `mutation ($code: String!, $name: String!) { confirmTotp(code: $code, name: $name) }`;
const REMOVE = `mutation ($token: String!, $totp: String) { removeTotp(token: $token, totp: $totp) }`;
const EMAIL_CODE = `mutation ($token: String!, $totp: String) {
  setSecondFactorEmailCode(token: $token, enabled: false, totp: $totp)
}`;
const DISABLE = `mutation ($token: String!, $code: String) { disableSecondFactor(token: $token, code: $code) }`;
const SETTINGS = `{ secondFactorSettings { totpAvailable totpApp { name lastUsedAt } emailCodeEnabled } }`;

/** What the app on the phone shows; `steps` moves its clock by 30 s each. */
const appCode = (secret: string, steps = 0) =>
  totpFor(secret, 'test').generate({ timestamp: Date.now() + steps * 30_000 });
const wrong = (code: string) => (code === '000000' ? '000001' : '000000');

describe('authenticator app (integration)', () => {
  let app: INestApplication;
  let testDb: TestDb;
  let org: string;

  const newAgent = () => request.agent(app.getHttpServer());

  async function lastCode(email: string): Promise<string> {
    const rows = await testDb.db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.recipientEmail, email),
          eq(notifications.type, 'secondFactorCode'),
        ),
      )
      .orderBy(notifications.createdAt);
    return (rows.at(-1)!.payload as { code: string }).code;
  }

  async function enrolled() {
    const who = await createPartner(testDb, org);
    const agent = newAgent();
    await gql(agent, SIGN_IN, { email: who.email, password: who.password });
    const start = await gql(agent, START_ENABLE, { password: TEST_PASSWORD });
    const done = await gql(agent, ENABLE, {
      token: start.data!.startEnableSecondFactor.token,
      code: await lastCode(who.email),
    });
    return { who, agent, codes: done.data!.enableSecondFactor as string[] };
  }

  async function change(agent: Agent): Promise<string> {
    const res = await gql(agent, START_CHANGE, { password: TEST_PASSWORD });
    return res.data!.startSecondFactorChange.token as string;
  }

  /** Forgets the last used code, so a test does not wait 30 seconds. */
  const rewind = (accountId: string) =>
    testDb.db
      .update(totpSecrets)
      .set({ lastUsedStep: 0 })
      .where(eq(totpSecrets.accountId, accountId));

  async function withApp() {
    const user = await enrolled();
    const res = await gql(user.agent, SETUP, {
      token: await change(user.agent),
      code: await lastCode(user.who.email),
    });
    const secret = res.data!.startTotpSetup.secret as string;
    const confirmed = await gql(user.agent, CONFIRM, {
      name: 'Phone',
      code: appCode(secret),
    });
    expect(confirmed.errors).toBeUndefined();
    await rewind(user.who.accountId);
    return { ...user, secret };
  }

  async function passwordStep(email: string) {
    const agent = newAgent();
    const res = await gql(agent, SIGN_IN, { email, password: TEST_PASSWORD });
    return { agent, challenge: res.data!.signIn.challenge };
  }

  const settings = async (agent: Agent) =>
    (await gql(agent, SETTINGS)).data!.secondFactorSettings;

  beforeAll(async () => {
    testDb = createTestDb();
    org = await createOrg(testDb);
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
    await testDb.close();
  });

  it('works only after its first code, and stores no readable secret', async () => {
    const { who, agent } = await enrolled();
    const res = await gql(agent, SETUP, {
      token: await change(agent),
      code: await lastCode(who.email),
    });
    const { secret, qrCode } = res.data!.startTotpSetup;
    expect(qrCode).toMatch(/^data:image\/png;base64,/);
    expect((await settings(agent)).totpApp).toBeNull();

    const miss = await gql(agent, CONFIRM, { name: 'Phone', code: wrong(appCode(secret)) });
    expect(errorOf(miss)?.code).toBe('SECOND_FACTOR_INVALID');
    expect(
      (await gql(agent, CONFIRM, { name: 'Phone', code: appCode(secret) })).errors,
    ).toBeUndefined();
    expect((await settings(agent)).totpApp).toEqual({
      name: 'Phone',
      lastUsedAt: null,
    });

    const [row] = await testDb.db
      .select()
      .from(totpSecrets)
      .where(eq(totpSecrets.accountId, who.accountId));
    expect(row!.secret).not.toContain(secret);
    const log = await testDb.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.objectId, who.accountId));
    expect(log.map((e) => e.action)).toContain('account.2fa.totp_add');
    expect(JSON.stringify(log)).not.toContain(secret);
  });

  it('passes the second step once per code, without an e-mail', async () => {
    const { who, secret } = await withApp();
    const first = await passwordStep(who.email);
    expect(first.challenge).toMatchObject({
      codeSent: false,
      totp: true,
      totpName: 'Phone',
      emailAllowed: true,
    });
    const code = appCode(secret);
    const res = await gql(first.agent, VERIFY, {
      token: first.challenge.token,
      totp: code,
    });
    expect(res.data!.verifySecondFactor.id).toBe(who.accountId);
    expect(
      (await settings(first.agent)).totpApp.lastUsedAt,
    ).not.toBeNull();

    const again = await passwordStep(who.email);
    const replay = await gql(again.agent, VERIFY, {
      token: again.challenge.token,
      totp: code,
    });
    expect(errorOf(replay)?.code).toBe('SECOND_FACTOR_INVALID');
  });

  it('counts wrong codes and then refuses the right one', async () => {
    const { who, secret } = await withApp();
    const { agent, challenge } = await passwordStep(who.email);
    for (let i = 0; i < 10; i++) {
      await gql(agent, VERIFY, {
        token: challenge.token,
        totp: wrong(appCode(secret)),
      });
    }
    const res = await gql(agent, VERIFY, {
      token: challenge.token,
      totp: appCode(secret),
    });
    expect(errorOf(res)?.code).toBe('TOO_MANY_ATTEMPTS');
  });

  it('keeps the working app until a new one is confirmed', async () => {
    const { who, agent, secret } = await withApp();
    const next = await gql(agent, SETUP, {
      token: await change(agent),
      totp: appCode(secret),
    });
    const replacement = next.data!.startTotpSetup.secret as string;
    await rewind(who.accountId);
    const signIn = async (code: string) => {
      const step = await passwordStep(who.email);
      return gql(step.agent, VERIFY, {
        token: step.challenge.token,
        totp: code,
      });
    };
    expect((await signIn(appCode(secret))).errors).toBeUndefined();

    await gql(agent, CONFIRM, { name: 'Tablet', code: appCode(replacement) });
    await rewind(who.accountId);
    expect(errorOf(await signIn(appCode(secret)))?.code).toBe(
      'SECOND_FACTOR_INVALID',
    );
    expect((await signIn(appCode(replacement))).errors).toBeUndefined();
  });

  it('lets the e-mailed code go, and brings it back when the app is removed', async () => {
    const { who, agent, secret } = await withApp();
    const off = await gql(agent, EMAIL_CODE, {
      token: await change(agent),
      totp: appCode(secret),
    });
    expect(off.errors).toBeUndefined();
    expect((await passwordStep(who.email)).challenge.emailAllowed).toBe(false);

    await rewind(who.accountId);
    const removed = await gql(agent, REMOVE, {
      token: await change(agent),
      totp: appCode(secret),
    });
    expect(removed.errors).toBeUndefined();
    expect(await settings(agent)).toMatchObject({
      totpApp: null,
      emailCodeEnabled: true,
    });
  });

  it('goes away when 2FA is turned off', async () => {
    const { who, agent, codes } = await withApp();
    await gql(agent, DISABLE, {
      token: await change(agent),
      code: codes[0],
    });
    const rows = await testDb.db
      .select()
      .from(totpSecrets)
      .where(eq(totpSecrets.accountId, who.accountId));
    expect(rows).toHaveLength(0);
  });
});
