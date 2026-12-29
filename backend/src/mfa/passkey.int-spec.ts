import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import {
  createOrg,
  createPartner,
  TEST_PASSWORD,
  type PartnerFixture,
} from '../../test/support/fixtures.js';
import { createTestApp, errorOf, gql, type Agent } from '../../test/support/app.js';
import { SoftwarePasskey } from '../../test/support/authenticator.js';
import { createTestDb, type TestDb } from '../../test/support/test-db.js';
import {
  auditLog,
  notifications,
  webauthnChallenges,
  webauthnCredentials,
} from '../db/schema/index.js';
import { orgTables } from '../db/org/org-tables.js';

const SIGN_IN = `mutation ($email: String!, $password: String!) {
  signIn(email: $email, password: $password) { viewer { id } challenge { token codeSent passkey emailAllowed } }
}`;
const START_ENABLE = `mutation ($password: String!) { startEnableSecondFactor(password: $password) { token } }`;
const ENABLE = `mutation ($token: String!, $code: String!) { enableSecondFactor(token: $token, code: $code) }`;
const START_CHANGE = `mutation ($password: String!) { startSecondFactorChange(password: $password) { token codeSent passkey emailAllowed } }`;
const RESEND = `mutation ($token: String!) { resendSecondFactorCode(token: $token) { token } }`;
const STEP = `mutation ($token: String!) { secondFactorPasskeyOptions(token: $token) { token options } }`;
const VERIFY = `mutation ($token: String!, $code: String, $passkey: PasskeyProofInput) {
  verifySecondFactor(token: $token, code: $code, passkey: $passkey, trustDevice: false) { id }
}`;
const START_ADD = `mutation ($token: String!, $code: String, $passkey: PasskeyProofInput) {
  startPasskeyRegistration(token: $token, code: $code, passkey: $passkey) { token options }
}`;
const ADD = `mutation ($passkey: PasskeyProofInput!, $name: String!) { addPasskey(passkey: $passkey, name: $name) }`;
const REMOVE = `mutation ($token: String!, $id: ID!, $code: String, $passkey: PasskeyProofInput) {
  removePasskey(token: $token, id: $id, code: $code, passkey: $passkey)
}`;
const EMAIL_CODE = `mutation ($token: String!, $enabled: Boolean!, $code: String, $passkey: PasskeyProofInput) {
  setSecondFactorEmailCode(token: $token, enabled: $enabled, code: $code, passkey: $passkey)
}`;
const DISABLE = `mutation ($token: String!, $code: String) { disableSecondFactor(token: $token, code: $code) }`;
const START_LOGIN = `mutation { startPasskeyLogin { token options } }`;
const LOGIN = `mutation ($passkey: PasskeyProofInput!) { finishPasskeyLogin(passkey: $passkey) { id } }`;
const SETTINGS = `{ secondFactorSettings { enabled emailCodeEnabled passkeyRpId passkeys { id name lastUsedAt credentialId } } }`;

describe('passkeys (integration)', () => {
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

  /** A Partner with 2FA on, signed in. */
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

  async function change(agent: Agent) {
    const res = await gql(agent, START_CHANGE, { password: TEST_PASSWORD });
    return res.data!.startSecondFactorChange as {
      token: string;
      codeSent: boolean;
      passkey: boolean;
      emailAllowed: boolean;
    };
  }

  /** What a key answers for a pending step. */
  async function proof(key: SoftwarePasskey, token: string) {
    const res = await gql(newAgent(), STEP, { token });
    const step = res.data!.secondFactorPasskeyOptions;
    return { token: step.token as string, response: key.sign(step.options) };
  }

  /** 2FA on and one passkey added, confirmed with an e-mailed code. */
  async function withKey() {
    const user = await enrolled();
    const key = new SoftwarePasskey();
    const { token } = await change(user.agent);
    const start = await gql(user.agent, START_ADD, {
      token,
      code: await lastCode(user.who.email),
    });
    const ceremony = start.data!.startPasskeyRegistration;
    const added = await gql(user.agent, ADD, {
      name: 'MacBook',
      passkey: {
        token: ceremony.token,
        response: key.register(ceremony.options),
      },
    });
    expect(added.errors).toBeUndefined();
    return { ...user, key };
  }

  async function startLogin() {
    const res = await gql(newAgent(), START_LOGIN);
    return res.data!.startPasskeyLogin as { token: string; options: string };
  }

  const login = (token: string, response: string, agent = newAgent()) =>
    gql(agent, LOGIN, { passkey: { token, response } });

  const settings = async (agent: Agent) =>
    (await gql(agent, SETTINGS)).data!.secondFactorSettings;

  async function passwordStep(who: PartnerFixture) {
    const agent = newAgent();
    const res = await gql(agent, SIGN_IN, {
      email: who.email,
      password: who.password,
    });
    return { agent, challenge: res.data!.signIn.challenge };
  }

  beforeAll(async () => {
    testDb = createTestDb();
    org = await createOrg(testDb);
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
    await testDb.close();
  });

  it('adds a key and signs in with it, without e-mail or password', async () => {
    const { who, agent, key } = await withKey();
    expect((await settings(agent)).passkeys).toMatchObject([
      { name: 'MacBook', lastUsedAt: null },
    ]);

    const { token, options } = await startLogin();
    const response = key.sign(options);
    const other = newAgent();
    const res = await login(token, response, other);
    expect(res.data!.finishPasskeyLogin.id).toBe(who.accountId);
    expect((await gql(other, '{ viewer { id } }')).data!.viewer).not.toBeNull();
    // The same answer cannot be played again.
    expect(errorOf(await login(token, response))?.code).toBe('PASSKEY_FAILED');

    const log = await testDb.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.objectId, who.accountId));
    expect(log.map((e) => e.action)).toContain('account.2fa.passkey_add');
  });

  it('refuses another site, an unverified person, an old challenge and an unknown key', async () => {
    const { key } = await withKey();
    const attempt = async (
      sign: (options: string) => string,
      before?: () => Promise<unknown>,
    ) => {
      const { token, options } = await startLogin();
      await before?.();
      return errorOf(await login(token, sign(options)))?.code;
    };

    expect(
      await attempt((o) => key.sign(o, { origin: 'https://evil.example' })),
    ).toBe('PASSKEY_FAILED');
    expect(await attempt((o) => key.sign(o, { userVerified: false }))).toBe(
      'PASSKEY_FAILED',
    );
    expect(await attempt((o) => new SoftwarePasskey().sign(o))).toBe(
      'PASSKEY_UNKNOWN',
    );
    expect(
      await attempt(
        (o) => key.sign(o),
        () =>
          testDb.db
            .update(webauthnChallenges)
            .set({ expiresAt: new Date(Date.now() - 1000) }),
      ),
    ).toBe('PASSKEY_FAILED');
    expect(await attempt((o) => key.sign(o))).toBeUndefined();
  });

  it('keeps a blocked account out', async () => {
    const { who, key } = await withKey();
    const { partners } = orgTables(org);
    await testDb.db
      .update(partners)
      .set({ state: 'DEACTIVATED' })
      .where(eq(partners.accountId, who.accountId));
    const { token, options } = await startLogin();
    expect(errorOf(await login(token, key.sign(options)))?.code).toBe(
      'ACCOUNT_DEACTIVATED',
    );
  });

  it('passes the second step with a key; the code goes out only on request', async () => {
    const { who, key } = await withKey();
    const before = await testDb.db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientEmail, who.email));
    const { agent, challenge } = await passwordStep(who);
    expect(challenge).toMatchObject({
      codeSent: false,
      passkey: true,
      emailAllowed: true,
    });
    const after = await testDb.db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientEmail, who.email));
    expect(after).toHaveLength(before.length);
    expect(
      (await gql(agent, RESEND, { token: challenge.token })).errors,
    ).toBeUndefined();

    const passkey = await proof(key, challenge.token);
    const res = await gql(agent, VERIFY, { token: challenge.token, passkey });
    expect(res.data!.verifySecondFactor.id).toBe(who.accountId);
  });

  it("does not take somebody else's key for the second step", async () => {
    const first = await withKey();
    const second = await withKey();
    const { agent, challenge } = await passwordStep(first.who);
    const step = (await gql(agent, STEP, { token: challenge.token })).data!
      .secondFactorPasskeyOptions;
    const res = await gql(agent, VERIFY, {
      token: challenge.token,
      passkey: { token: step.token, response: second.key.sign(step.options) },
    });
    expect(errorOf(res)?.code).toBe('PASSKEY_FAILED');
  });

  it('turns the e-mailed code off only with a key, and then refuses it', async () => {
    const plain = await enrolled();
    const first = await change(plain.agent);
    const refused = await gql(plain.agent, EMAIL_CODE, {
      token: first.token,
      enabled: false,
      code: await lastCode(plain.who.email),
    });
    expect(errorOf(refused)?.code).toBe('EMAIL_CODE_REQUIRED');

    const { who, agent, key, codes } = await withKey();
    const step = await change(agent);
    const off = await gql(agent, EMAIL_CODE, {
      token: step.token,
      enabled: false,
      passkey: await proof(key, step.token),
    });
    expect(off.errors).toBeUndefined();

    const next = await passwordStep(who);
    expect(next.challenge).toMatchObject({
      codeSent: false,
      emailAllowed: false,
    });
    const resend = await gql(next.agent, RESEND, {
      token: next.challenge.token,
    });
    expect(errorOf(resend)?.code).toBe('VALIDATION_FAILED');
    // A recovery code stays as the way back in.
    const res = await gql(next.agent, VERIFY, {
      token: next.challenge.token,
      code: codes[0],
    });
    expect(res.data!.verifySecondFactor.id).toBe(who.accountId);
  });

  it('turns the e-mailed code back on with the last key removed', async () => {
    const { agent, key } = await withKey();
    const off = await change(agent);
    await gql(agent, EMAIL_CODE, {
      token: off.token,
      enabled: false,
      passkey: await proof(key, off.token),
    });
    const [passkey] = (await settings(agent)).passkeys;
    const step = await change(agent);
    const removed = await gql(agent, REMOVE, {
      token: step.token,
      id: passkey.id,
      passkey: await proof(key, step.token),
    });
    expect(removed.errors).toBeUndefined();
    expect(await settings(agent)).toMatchObject({
      emailCodeEnabled: true,
      passkeys: [],
    });
    const { token, options } = await startLogin();
    expect(errorOf(await login(token, key.sign(options)))?.code).toBe(
      'PASSKEY_UNKNOWN',
    );
  });

  it('removes the keys when 2FA is turned off', async () => {
    const { who, agent, codes } = await withKey();
    const step = await change(agent);
    await gql(agent, DISABLE, { token: step.token, code: codes[0] });
    const rows = await testDb.db
      .select()
      .from(webauthnCredentials)
      .where(eq(webauthnCredentials.accountId, who.accountId));
    expect(rows).toHaveLength(0);
  });
});
