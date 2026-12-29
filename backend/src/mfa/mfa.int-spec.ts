import type { INestApplication } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import request from 'supertest';
import {
  createOrg,
  createPartner,
  createSuperAdmin,
  TEST_PASSWORD,
  type PartnerFixture,
} from '../../test/support/fixtures.js';
import { createTestApp, errorOf, gql, type Agent } from '../../test/support/app.js';
import { createTestDb, type TestDb } from '../../test/support/test-db.js';
import {
  accounts,
  auditLog,
  mfaChallenges,
  notifications,
  sessions,
  trustedDevices,
} from '../db/schema/index.js';

const SIGN_IN = `mutation ($email: String!, $password: String!) {
  signIn(email: $email, password: $password) { viewer { id mfaEnabled } challenge { token codeSent } }
}`;
const VERIFY = `mutation ($token: String!, $code: String!, $trustDevice: Boolean!) {
  verifySecondFactor(token: $token, code: $code, trustDevice: $trustDevice) { id mfaEnabled }
}`;
const RESEND = `mutation ($token: String!) { resendSecondFactorCode(token: $token) { token } }`;
const START_ENABLE = `mutation ($password: String!) { startEnableSecondFactor(password: $password) { token codeSent } }`;
const ENABLE = `mutation ($token: String!, $code: String!) { enableSecondFactor(token: $token, code: $code) }`;
const START_CHANGE = `mutation ($password: String!) { startSecondFactorChange(password: $password) { token } }`;
const DISABLE = `mutation ($token: String!, $code: String!) { disableSecondFactor(token: $token, code: $code) }`;
const REGENERATE = `mutation ($token: String!, $code: String!) { regenerateRecoveryCodes(token: $token, code: $code) }`;
const SETTINGS = '{ secondFactorSettings { enabled recoveryCodesLeft trustedDevices thisDeviceTrusted } }';
const RESET = `mutation ($id: ID!) { resetSecondFactor(id: $id) { id allowedActions } }`;
const VIEWER = '{ viewer { id } }';

describe('two-factor authentication (integration)', () => {
  let app: INestApplication;
  let testDb: TestDb;
  let org: string;

  const newAgent = () => request.agent(app.getHttpServer());
  const signIn = (agent: Agent, who: PartnerFixture) =>
    gql(agent, SIGN_IN, { email: who.email, password: who.password });

  /** The newest code queued for an address (the tests never send mail). */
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
  const wrong = (code: string) => (code === '000000' ? '000001' : '000000');

  /** A Partner signed in with a password only. */
  async function loggedIn(options: Parameters<typeof createPartner>[2] = {}) {
    const who = await createPartner(testDb, org, options);
    const agent = newAgent();
    await signIn(agent, who);
    return { who, agent };
  }

  /** A Partner who has turned 2FA on, with the recovery codes. */
  async function enrolled(options: Parameters<typeof createPartner>[2] = {}) {
    const { who, agent } = await loggedIn(options);
    const start = await gql(agent, START_ENABLE, { password: TEST_PASSWORD });
    const done = await gql(agent, ENABLE, {
      token: start.data!.startEnableSecondFactor.token,
      code: await lastCode(who.email),
    });
    return { who, agent, codes: done.data!.enableSecondFactor as string[] };
  }

  /** The password step of a new browser. */
  async function challenge(who: PartnerFixture, agent = newAgent()) {
    const res = await signIn(agent, who);
    return { agent, token: res.data!.signIn.challenge.token as string };
  }

  const verify = (
    agent: Agent,
    token: string,
    code: string,
    trustDevice = false,
  ) => gql(agent, VERIFY, { token, code, trustDevice });

  beforeAll(async () => {
    testDb = createTestDb();
    org = await createOrg(testDb);
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
    await testDb.close();
  });

  it('signs in with the password alone while 2FA is off', async () => {
    const who = await createPartner(testDb, org);
    const res = await signIn(newAgent(), who);
    expect(res.data!.signIn).toEqual({
      viewer: { id: who.accountId, mfaEnabled: false },
      challenge: null,
    });
  });

  it('turns on with the password and a code, and ends the other sessions', async () => {
    const who = await createPartner(testDb, org);
    const agent = newAgent();
    const other = newAgent();
    await signIn(agent, who);
    await signIn(other, who);

    const bad = await gql(agent, START_ENABLE, { password: 'not the password' });
    expect(errorOf(bad)?.code).toBe('INVALID_CREDENTIALS');

    const start = await gql(agent, START_ENABLE, { password: TEST_PASSWORD });
    const token = start.data!.startEnableSecondFactor.token as string;
    const code = await lastCode(who.email);
    const miss = await gql(agent, ENABLE, { token, code: wrong(code) });
    expect(errorOf(miss)).toMatchObject({
      code: 'SECOND_FACTOR_INVALID',
      attemptsLeft: '4',
    });
    const done = await gql(agent, ENABLE, { token, code });
    expect(done.data!.enableSecondFactor).toHaveLength(10);

    expect((await gql(agent, VIEWER)).data!.viewer).not.toBeNull();
    expect((await gql(other, VIEWER)).data!.viewer).toBeNull();
    const log = await testDb.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.objectId, who.accountId));
    expect(log.map((e) => e.action)).toContain('account.2fa.enable');
    expect(JSON.stringify(log)).not.toContain(code);
  });

  it('gives no session before the second step', async () => {
    const { who } = await enrolled();
    const agent = newAgent();
    const before = await testDb.db
      .select()
      .from(sessions)
      .where(eq(sessions.accountId, who.accountId));

    const res = await signIn(agent, who);
    expect(res.data!.signIn.viewer).toBeNull();
    expect((await gql(agent, VIEWER)).data!.viewer).toBeNull();
    const after = await testDb.db
      .select()
      .from(sessions)
      .where(eq(sessions.accountId, who.accountId));
    expect(after).toHaveLength(before.length);

    const done = await verify(
      agent,
      res.data!.signIn.challenge.token,
      await lastCode(who.email),
    );
    expect(done.data!.verifySecondFactor).toEqual({
      id: who.accountId,
      mfaEnabled: true,
    });
    expect((await gql(agent, VIEWER)).data!.viewer.id).toBe(who.accountId);
  });

  it('keeps the old login mutation closed for such an account', async () => {
    const { who } = await enrolled();
    const res = await gql(
      newAgent(),
      `mutation ($email: String!, $password: String!) { login(email: $email, password: $password) { id } }`,
      { email: who.email, password: who.password },
    );
    expect(errorOf(res)?.code).toBe('SECOND_FACTOR_REQUIRED');
  });

  it('accepts a code and a pending step only once', async () => {
    const { who } = await enrolled();
    const { agent, token } = await challenge(who);
    const code = await lastCode(who.email);
    await verify(agent, token, code);
    const again = await verify(newAgent(), token, code);
    expect(errorOf(again)?.code).toBe('SECOND_FACTOR_EXPIRED');
  });

  it('kills a code after five wrong entries and limits the account', async () => {
    const { who } = await enrolled();
    const first = await challenge(who);
    const code = await lastCode(who.email);
    for (let i = 0; i < 5; i++) await verify(first.agent, first.token, wrong(code));
    const dead = await verify(first.agent, first.token, code);
    expect(errorOf(dead)?.code).toBe('EMAIL_CODE_EXPIRED');

    const second = await challenge(who);
    const next = await lastCode(who.email);
    for (let i = 0; i < 5; i++) await verify(second.agent, second.token, wrong(next));
    const third = await challenge(who);
    const refused = await verify(third.agent, third.token, await lastCode(who.email));
    expect(errorOf(refused)?.code).toBe('TOO_MANY_ATTEMPTS');
  });

  it('refuses an expired code', async () => {
    const { who } = await enrolled();
    const { agent, token } = await challenge(who);
    await testDb.db
      .update(mfaChallenges)
      .set({ codeExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(mfaChallenges.accountId, who.accountId));
    const res = await verify(agent, token, await lastCode(who.email));
    expect(errorOf(res)?.code).toBe('EMAIL_CODE_EXPIRED');
  });

  it('limits re-sending: one a minute, five an hour', async () => {
    const { who } = await enrolled(); // the first code of this hour
    const { agent, token } = await challenge(who); // the second
    const soon = await gql(agent, RESEND, { token });
    expect(errorOf(soon)?.code).toBe('EMAIL_CODE_TOO_SOON');

    await challenge(who);
    await challenge(who);
    await challenge(who);
    const sixth = await signIn(newAgent(), who);
    expect(sixth.data!.signIn.challenge.codeSent).toBe(false);
  });

  it('accepts a recovery code once', async () => {
    const { who, codes } = await enrolled();
    const first = await challenge(who);
    const ok = await verify(first.agent, first.token, codes[0]!.toUpperCase());
    expect(ok.data!.verifySecondFactor.id).toBe(who.accountId);

    const second = await challenge(who);
    const reused = await verify(second.agent, second.token, codes[0]!);
    expect(errorOf(reused)?.code).toBe('SECOND_FACTOR_INVALID');
    const left = await gql(first.agent, SETTINGS);
    expect(left.data!.secondFactorSettings.recoveryCodesLeft).toBe(9);
  });

  it('skips the second step on a trusted device, until it expires', async () => {
    const { who } = await enrolled();
    const { agent, token } = await challenge(who);
    await verify(agent, token, await lastCode(who.email), true);

    const again = await signIn(agent, who);
    expect(again.data!.signIn.viewer.id).toBe(who.accountId);
    // Another browser is not trusted.
    expect((await signIn(newAgent(), who)).data!.signIn.viewer).toBeNull();

    await testDb.db
      .update(trustedDevices)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(trustedDevices.accountId, who.accountId));
    expect((await signIn(agent, who)).data!.signIn.viewer).toBeNull();
  });

  it('lists trusted devices and forgets one, only of its own account', async () => {
    const LIST = '{ secondFactorSettings { trustedDeviceList { id current expiresAt } } }';
    const FORGET = 'mutation ($id: ID!) { forgetTrustedDevice(id: $id) }';
    const { who } = await enrolled();
    const first = await challenge(who);
    await verify(first.agent, first.token, await lastCode(who.email), true);

    const list = await gql(first.agent, LIST);
    const [device] = list.data!.secondFactorSettings.trustedDeviceList;
    expect(device.current).toBe(true);

    const { agent: stranger } = await loggedIn();
    expect(errorOf(await gql(stranger, FORGET, { id: device.id }))?.code).toBe('NOT_FOUND');

    expect((await gql(first.agent, FORGET, { id: device.id })).data!.forgetTrustedDevice).toBe(true);
    const after = await gql(first.agent, LIST);
    expect(after.data!.secondFactorSettings.trustedDeviceList).toEqual([]);
    expect((await signIn(first.agent, who)).data!.signIn.viewer).toBeNull();
  });

  it('makes new recovery codes only after the password and a code', async () => {
    const { who, agent, codes } = await enrolled();
    const start = await gql(agent, START_CHANGE, { password: TEST_PASSWORD });
    const res = await gql(agent, REGENERATE, {
      token: start.data!.startSecondFactorChange.token,
      code: await lastCode(who.email),
    });
    expect(res.data!.regenerateRecoveryCodes).toHaveLength(10);
    const pending = await challenge(who);
    const old = await verify(pending.agent, pending.token, codes[0]!);
    expect(errorOf(old)?.code).toBe('SECOND_FACTOR_INVALID');
  });

  it('turns off with the password and a recovery code', async () => {
    const { who, agent, codes } = await enrolled();
    const start = await gql(agent, START_CHANGE, { password: TEST_PASSWORD });
    const res = await gql(agent, DISABLE, {
      token: start.data!.startSecondFactorChange.token,
      code: codes[1]!,
    });
    expect(res.data!.disableSecondFactor).toBe(true);
    expect((await signIn(newAgent(), who)).data!.signIn.viewer.mfaEnabled).toBe(
      false,
    );
  });

  it('does not let a sign-in step change the settings', async () => {
    const { who, agent } = await enrolled();
    const pending = await challenge(who);
    const res = await gql(agent, DISABLE, {
      token: pending.token,
      code: await lastCode(who.email),
    });
    expect(errorOf(res)?.code).toBe('SECOND_FACTOR_EXPIRED');
  });

  it('can be reset from above, with a log entry, but not by oneself', async () => {
    const boss = await loggedIn({ role: 'PLATINUM' });
    const { who } = await enrolled({ recommenderId: boss.who.accountId });

    const res = await gql(boss.agent, RESET, { id: who.accountId });
    expect(res.errors).toBeUndefined();
    expect(res.data!.resetSecondFactor.allowedActions).not.toContain(
      'RESET_SECOND_FACTOR',
    );
    expect((await signIn(newAgent(), who)).data!.signIn.viewer).not.toBeNull();
    const [row] = await testDb.db
      .select()
      .from(accounts)
      .where(
        and(eq(accounts.id, who.accountId), isNull(accounts.mfaEnabledAt)),
      );
    expect(row).toBeDefined();

    const own = await enrolled({ role: 'PLATINUM' });
    const self = await gql(own.agent, RESET, { id: own.who.accountId });
    expect(errorOf(self)).toMatchObject({ code: 'FORBIDDEN', reason: 'self' });
  });

  it('can be reset by the SuperAdministrator', async () => {
    const admin = await createSuperAdmin(testDb);
    const agent = newAgent();
    await signIn(agent, admin);
    const { who } = await enrolled();
    const res = await gql(agent, RESET, { id: who.accountId });
    expect(res.errors).toBeUndefined();
  });
});
