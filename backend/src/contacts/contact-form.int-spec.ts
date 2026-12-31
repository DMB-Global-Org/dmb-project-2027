import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import {
  type Agent,
  createTestApp,
  errorOf,
  gql,
} from '../../test/support/app.js';
import {
  createOrgWithRoot,
  createPartner,
  TEST_PASSWORD,
  uniqueEmail,
} from '../../test/support/fixtures.js';
import { createTestDb, type TestDb } from '../../test/support/test-db.js';
import {
  appSettings,
  auditLog,
  consents,
  consentTexts,
  contacts,
  partnerRuleAcceptances,
} from '../db/schema/index.js';
import { FORM_LIMITS, FormThrottle } from './form-throttle.js';

const LOGIN = `mutation ($email: String!, $password: String!) {
  login(email: $email, password: $password) { id }
}`;
const MINE = '{ myContactForm { blocked url qrCode } }';
const RENEW = 'mutation { renewContactForm { url qrCode } }';
const REVOKE = 'mutation { revokeContactForm }';
const OPEN = `query ($code: String!) { contactForm(code: $code) {
  partnerName controller { name } texts { id kind } } }`;
const SUBMIT = `mutation ($input: ContactFormInput!) { submitContactForm(input: $input) }`;
const ACCEPT =
  'mutation ($textId: ID!) { acceptPartnerRules(textId: $textId) }';
const OVERVIEW = `{ contactsOverview { rulesToAccept { id }
  contacts { id firstName lastName } formNotices { id kind name } } }`;
const OPEN_CARD = `mutation ($id: ID!) { openContact(id: $id) {
  infoMessage consents { kind } } }`;

const KINDS = [
  'REGULATIONS',
  'DATA_NOTICE',
  'MARKETING_EMAIL',
  'MARKETING_PARTNER',
  'PARTNER_RULES',
] as const;

describe('public contact form (integration)', () => {
  let app: INestApplication;
  let testDb: TestDb;

  const agentFor = async (email: string): Promise<Agent> => {
    const agent = request.agent(app.getHttpServer());
    await gql(agent, LOGIN, { email, password: TEST_PASSWORD });
    return agent;
  };
  const overview = async (agent: Agent) =>
    (await gql(agent, OVERVIEW)).data!.contactsOverview;
  const anonymous = () => request.agent(app.getHttpServer());

  /** An active Partner with a working code. */
  const partner = async () => {
    const { org, root } = await createOrgWithRoot(testDb);
    const member = await createPartner(testDb, org, {
      recommenderId: root.accountId,
    });
    const agent = await agentFor(member.email);
    const { rulesToAccept } = await overview(agent);
    await gql(agent, ACCEPT, { textId: rulesToAccept.id });
    const { url } = (await gql(agent, RENEW)).data!.renewContactForm;
    const code: string = url.split('/').pop();
    return { agent, root, code };
  };

  const textIds = async (code: string): Promise<string[]> =>
    (await gql(anonymous(), OPEN, { code })).data!.contactForm.texts.map(
      (t: { id: string }) => t.id,
    );
  const submit = async (code: string, over: object = {}) =>
    gql(anonymous(), SUBMIT, {
      input: {
        code,
        firstName: 'Jan',
        lastName: 'Gość',
        email: uniqueEmail(),
        phone: '+48 600 100 200',
        locale: 'pl',
        ageConfirmed: true,
        accepted: true,
        marketingEmail: true,
        marketingPartner: false,
        textIds: await textIds(code),
        ...over,
      },
    });

  beforeAll(async () => {
    testDb = createTestDb();
    app = await createTestApp();
    await testDb.db.delete(consents);
    await testDb.db.delete(partnerRuleAcceptances);
    await testDb.db.delete(consentTexts);
    await testDb.db.insert(consentTexts).values(
      KINDS.map((kind) => ({
        kind,
        version: 1,
        content: { pl: kind, de: kind, en: kind },
      })),
    );
    const controller = { name: 'Testfirma', email: 'dane@example.com' };
    await testDb.db
      .insert(appSettings)
      .values({ key: 'data_controller', value: controller })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: { value: controller },
      });
  });

  beforeEach(() => {
    // Every test here comes from one address.
    for (const key of ['ip:::ffff:127.0.0.1', 'ip:::1', 'ip:127.0.0.1']) {
      app.get(FormThrottle).reset(key);
    }
  });

  afterAll(async () => {
    await app.close();
    await testDb.close();
  });

  it('gives a Partner a code to print, replaced or revoked at will', async () => {
    const { agent, code } = await partner();
    const mine = (await gql(agent, MINE)).data!.myContactForm;
    expect(mine.url).toContain(`/join/${code}`);
    expect(mine.qrCode).toMatch(/^data:image\/png/);

    await gql(agent, RENEW);
    const old = await gql(anonymous(), OPEN, { code });
    expect(old.data!.contactForm).toBeNull();

    await gql(agent, REVOKE);
    expect((await gql(agent, MINE)).data!.myContactForm.url).toBeNull();
  });

  it('registers a guest with the consents they gave', async () => {
    const { agent, code } = await partner();
    const email = uniqueEmail();
    expect((await submit(code, { email })).errors).toBeUndefined();

    const [mine] = (await overview(agent)).contacts;
    expect(mine).toMatchObject({ firstName: 'Jan', lastName: 'Gość' });
    const card = (await gql(agent, OPEN_CARD, { id: mine.id })).data!
      .openContact;
    expect(card.infoMessage).toBeNull();
    expect(card.consents.map((c: { kind: string }) => c.kind).sort()).toEqual([
      'DATA_NOTICE',
      'MARKETING_EMAIL',
      'REGULATIONS',
    ]);

    const [entry] = await testDb.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.subjectContactId, mine.id));
    expect(entry).toMatchObject({ actorAccountId: null, ip: null });
    expect(JSON.stringify(entry)).not.toContain(email);
  });

  it('answers the same for a known address and changes nothing', async () => {
    const first = await partner();
    const second = await partner();
    const email = uniqueEmail();
    await submit(first.code, { email });

    const again = await submit(second.code, { email, firstName: 'Inny' });
    expect(again.data!.submitContactForm).toBe(true);
    expect((await overview(second.agent)).contacts).toEqual([]);
    expect((await overview(second.agent)).formNotices).toMatchObject([
      { kind: 'ALREADY_KNOWN', name: 'Inny Gość' },
    ]);
    const [row] = await testDb.db
      .select()
      .from(contacts)
      .where(eq(contacts.email, email));
    expect(row?.firstName).toBe('Jan');

    const asPartner = await submit(second.code, { email: first.root.email });
    expect(asPartner.data!.submitContactForm).toBe(true);
    expect(
      (await overview(second.agent)).formNotices.map(
        (n: { kind: string }) => n.kind,
      ),
    ).toContain('ALREADY_PARTNER');
  });

  it('requires age, the regulations and the texts shown', async () => {
    const { code } = await partner();
    for (const field of ['ageConfirmed', 'accepted']) {
      expect(errorOf(await submit(code, { [field]: false }))).toMatchObject({
        code: 'VALIDATION_FAILED',
        field,
      });
    }
    expect(errorOf(await submit(code, { textIds: [] }))).toMatchObject({
      code: 'TEXTS_CHANGED',
    });
  });

  it('limits how often one address may submit', async () => {
    const { code } = await partner();
    const ids = await textIds(code);
    let refused;
    for (let i = 0; i <= FORM_LIMITS.perIp && !refused; i++) {
      refused = errorOf(await submit(code, { textIds: ids }));
    }
    expect(refused).toMatchObject({ code: 'TOO_MANY_ATTEMPTS' });
  });
});
