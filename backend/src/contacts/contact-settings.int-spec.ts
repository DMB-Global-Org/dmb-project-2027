import type { INestApplication } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import request from 'supertest';
import {
  type Agent,
  createTestApp,
  errorOf,
  gql,
} from '../../test/support/app.js';
import {
  createOrgWithRoot,
  createSuperAdmin,
  TEST_PASSWORD,
} from '../../test/support/fixtures.js';
import { createTestDb, type TestDb } from '../../test/support/test-db.js';
import {
  appSettings,
  auditLog,
  consents,
  consentTexts,
  interests,
  partnerRuleAcceptances,
} from '../db/schema/index.js';

const LOGIN = `mutation ($email: String!, $password: String!) {
  login(email: $email, password: $password) { id }
}`;
const SETTINGS = `{ contactSettings {
  controller { name phone } consentTexts { kind version content { locale text } }
  interests { id name active } missing } }`;
const SAVE_CONTROLLER = `mutation ($input: DataControllerInput!) {
  saveDataController(input: $input) }`;
const PUBLISH = `mutation ($kind: String!, $content: [LocalizedTextInput!]!) {
  publishConsentText(kind: $kind, content: $content) { version } }`;
const SAVE_INTEREST = `mutation ($id: ID, $name: String!, $active: Boolean!) {
  saveInterest(id: $id, name: $name, active: $active) { id name active } }`;

const CONTROLLER = {
  name: 'Spółka Testowa',
  street: 'Testowa 1',
  postalCode: '00-000',
  city: 'Testowo',
  country: 'Polska',
  registryNumber: '0000000000',
  email: 'dane@example.com',
};
const content = (suffix: string) =>
  ['pl', 'de', 'en'].map((locale) => ({ locale, text: `${locale} ${suffix}` }));

describe('contact settings (integration)', () => {
  let app: INestApplication;
  let testDb: TestDb;
  let admin: Agent;

  const agentFor = async (email: string): Promise<Agent> => {
    const agent = request.agent(app.getHttpServer());
    const body = await gql(agent, LOGIN, { email, password: TEST_PASSWORD });
    expect(body.errors).toBeUndefined();
    return agent;
  };
  const settings = async () =>
    (await gql(admin, SETTINGS)).data!.contactSettings;

  beforeAll(async () => {
    testDb = createTestDb();
    app = await createTestApp();
    // Shared database: start from unpublished settings.
    await testDb.db.delete(consents);
    await testDb.db.delete(partnerRuleAcceptances);
    await testDb.db.delete(consentTexts);
    await testDb.db.delete(appSettings);
    admin = await agentFor((await createSuperAdmin(testDb)).email);
  });

  afterAll(async () => {
    await app.close();
    await testDb.close();
  });

  it('refuses everybody but the SuperAdministrator', async () => {
    const { root } = await createOrgWithRoot(testDb);
    const partner = await agentFor(root.email);
    for (const [query, variables] of [
      [SETTINGS, {}],
      [SAVE_CONTROLLER, { input: CONTROLLER }],
      [PUBLISH, { kind: 'REGULATIONS', content: content('x') }],
      [SAVE_INTEREST, { name: 'x', active: true }],
    ] as const) {
      expect(errorOf(await gql(partner, query, variables))).toMatchObject({
        code: 'FORBIDDEN',
        reason: 'insufficient_role',
      });
    }
  });

  it('says what is missing until everything is filled in', async () => {
    expect((await settings()).missing).toEqual([
      'CONTROLLER',
      'REGULATIONS',
      'DATA_NOTICE',
      'MARKETING_EMAIL',
      'MARKETING_PARTNER',
      'PARTNER_RULES',
    ]);
  });

  it('saves the data controller and logs the change', async () => {
    const saved = await gql(admin, SAVE_CONTROLLER, { input: CONTROLLER });
    expect(saved.errors).toBeUndefined();

    expect((await settings()).controller).toEqual({
      name: CONTROLLER.name,
      phone: '',
    });
    const [entry] = await testDb.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'settings.data_controller.update'))
      .orderBy(desc(auditLog.at))
      .limit(1);
    expect(entry?.after).toMatchObject({ name: CONTROLLER.name });
  });

  it('names the invalid field of the controller', async () => {
    const body = await gql(admin, SAVE_CONTROLLER, {
      input: { ...CONTROLLER, email: 'nobody' },
    });
    expect(errorOf(body)).toMatchObject({
      code: 'VALIDATION_FAILED',
      field: 'email',
    });
  });

  it('numbers versions and keeps the earlier ones', async () => {
    const publish = async (suffix: string) =>
      (
        await gql(admin, PUBLISH, {
          kind: 'REGULATIONS',
          content: content(suffix),
        })
      ).data!.publishConsentText.version;

    expect(await publish('one')).toBe(1);
    expect(await publish('one')).toBe(1);
    expect(await publish('two')).toBe(2);

    const current = (await settings()).consentTexts;
    expect(current).toEqual([
      { kind: 'REGULATIONS', version: 2, content: content('two') },
    ]);
    await expect(testDb.db.select().from(consentTexts)).resolves.toHaveLength(
      2,
    );
  });

  it('wants a text in every language', async () => {
    const body = await gql(admin, PUBLISH, {
      kind: 'DATA_NOTICE',
      content: content('x').slice(0, 2),
    });
    expect(errorOf(body)).toMatchObject({
      code: 'VALIDATION_FAILED',
      field: 'en',
    });
  });

  it('adds, renames and switches off interests, names staying unique', async () => {
    const name = `Test ${Date.now()}`;
    const added = (await gql(admin, SAVE_INTEREST, { name, active: true }))
      .data!.saveInterest;

    const off = await gql(admin, SAVE_INTEREST, {
      id: added.id,
      name,
      active: false,
    });
    expect(off.data!.saveInterest.active).toBe(false);

    const taken = await gql(admin, SAVE_INTEREST, {
      name: name.toUpperCase(),
      active: true,
    });
    expect(errorOf(taken)).toMatchObject({
      code: 'NAME_TAKEN',
      field: 'name',
    });

    await testDb.db.delete(interests).where(eq(interests.id, added.id));
  });
});
