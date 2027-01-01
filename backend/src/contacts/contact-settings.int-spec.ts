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
  messageTexts,
  notifications,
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

const MESSAGES = '{ messageTexts { kind version } }';
const SAVE_MESSAGE = `mutation ($kind: String!, $content: [MessageInput!]!) {
  saveMessageText(kind: $kind, content: $content) { version } }`;
const PREVIEW = `query ($kind: String!, $message: MessageInput!) {
  previewMessageText(kind: $kind, message: $message) { subject text } }`;
const SEND_TEST = `mutation ($kind: String!, $message: MessageInput!) {
  sendTestMessage(kind: $kind, message: $message) }`;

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
    await testDb.db.delete(messageTexts);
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

  it('queues a test of a system message and goes back to the built-in text', async () => {
    const SEND = `mutation ($kind: String!, $message: MessageInput!) {
      sendTestMessage(kind: $kind, message: $message) }`;
    const SAVE = `mutation ($kind: String!, $content: [MessageInput!]!) {
      saveMessageText(kind: $kind, content: $content) { version } }`;
    const RESET = `mutation ($kind: String!) { resetMessageText(kind: $kind) {
      version content { locale subject } } }`;
    const content = ['pl', 'de', 'en'].map((locale) => ({
      locale,
      subject: 'Mine',
      body: 'Go: {link}',
    }));
    const kind = 'PROMOTED';
    expect(
      errorOf(
        await gql(admin, SAVE, {
          kind,
          content: content.map((c) => ({ ...c, body: 'no link' })),
        }),
      ),
    ).toMatchObject({ code: 'MESSAGE_PLACEHOLDERS' });
    await gql(admin, SAVE, { kind, content });
    const sent = await gql(admin, SEND, { kind, message: content[0] });
    expect(sent.errors).toBeUndefined();
    const reset = (await gql(admin, RESET, { kind })).data!.resetMessageText;
    expect(reset.version).toBe(2);
    expect(reset.content[0].subject).toContain('Platyną');
  });

  it('rewords the e-mails, keeping the link and who holds the data', async () => {
    const message = (locale: string, body: string) => ({
      locale,
      subject: 'Temat {firstName}',
      body,
    });
    const full = '{company} {companyEmail} {link} {myData}';
    const all = (body: string) =>
      ['pl', 'de', 'en'].map((l) => message(l, body));

    const before = (await gql(admin, MESSAGES)).data!.messageTexts;
    // The system messages come first, then those to contacts.
    expect(before).toHaveLength(28);
    expect(before.slice(-5)).toMatchObject([
      { kind: 'CONFIRMATION', version: 0 },
      { kind: 'INFO', version: 0 },
      { kind: 'ACCESS', version: 0 },
      { kind: 'CARETAKER_CHANGE', version: 0 },
      { kind: 'CARETAKER_CHANGED', version: 0 },
    ]);

    for (const body of ['{company} {companyEmail}', `${full} {password}`]) {
      const refused = await gql(admin, SAVE_MESSAGE, {
        kind: 'CONFIRMATION',
        content: all(body),
      });
      expect(errorOf(refused)).toMatchObject({
        code: 'MESSAGE_PLACEHOLDERS',
        field: 'pl',
      });
    }

    const save = () =>
      gql(admin, SAVE_MESSAGE, { kind: 'CONFIRMATION', content: all(full) });
    expect((await save()).data!.saveMessageText.version).toBe(1);
    expect((await save()).data!.saveMessageText.version).toBe(1);

    const variables = { kind: 'CONFIRMATION', message: message('pl', full) };
    const preview = (await gql(admin, PREVIEW, variables)).data!
      .previewMessageText;
    expect(preview.subject).toBe('Temat Anna');
    expect(preview.text).toContain('/confirm/test');

    // A test goes to the SuperAdministrator and nobody else.
    await testDb.db.delete(notifications);
    await gql(admin, SEND_TEST, variables);
    const queued = await testDb.db.select().from(notifications);
    const viewer = (await gql(admin, '{ viewer { email } }')).data!.viewer;
    expect(queued.map((n) => n.recipientEmail)).toEqual([viewer.email]);

    const { root } = await createOrgWithRoot(testDb);
    const partner = await agentFor(root.email);
    for (const [query, vars] of [
      [MESSAGES, {}],
      [SAVE_MESSAGE, { kind: 'CONFIRMATION', content: all(full) }],
      [PREVIEW, variables],
      [SEND_TEST, variables],
    ] as const) {
      expect(errorOf(await gql(partner, query, vars))).toMatchObject({
        code: 'FORBIDDEN',
      });
    }
  });
});
