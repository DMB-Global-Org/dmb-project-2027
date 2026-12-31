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
  notifications,
  partnerRuleAcceptances,
} from '../db/schema/index.js';
import { ContactRetentionService } from './contact-retention.service.js';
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

const START_GUEST = 'mutation { startGuestMode }';
const GUEST_STATE = '{ viewer { id } guestLocked guestMode { passkey } }';
const SUBMIT_GUEST = `mutation ($input: GuestFormInput!) { submitGuestForm(input: $input) }`;
const UNLOCK =
  'mutation ($password: String) { unlockGuestMode(password: $password) }';
const END_GUEST = 'mutation { endGuestSession }';

const CONFIRM =
  'mutation ($token: String!) { confirmContactEmail(token: $token) }';
const OFFER =
  'query ($token: String!) { caretakerChange(token: $token) { partnerName } }';
const ACCEPT_CHANGE =
  'mutation ($token: String!) { acceptCaretakerChange(token: $token) }';
const CREATE =
  'mutation ($input: ContactInput!) { createContact(input: $input) { id } }';
const UPDATE = `mutation ($id: ID!, $input: ContactInput!) {
  updateContact(id: $id, input: $input) { id } }`;
const DELETE = 'mutation ($id: ID!) { deleteContact(id: $id) }';

const REQUEST =
  'mutation ($email: String!) { requestMyDataLink(email: $email) }';
const MY_FIELDS = 'firstName email needsAcceptance consents { kind given }';
const OPEN_MINE = `mutation ($token: String!) {
  openMyData(token: $token) { ${MY_FIELDS} } }`;
const UPDATE_MINE = `mutation ($token: String!, $input: MyDataInput!) {
  updateMyData(token: $token, input: $input) }`;
const CONSENT = `mutation ($token: String!, $kind: String!, $given: Boolean!, $accepted: Boolean!) {
  setMyConsent(token: $token, kind: $kind, given: $given, accepted: $accepted) {
    ${MY_FIELDS} } }`;
const DELETE_MINE =
  'mutation ($token: String!) { deleteMyData(token: $token) }';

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

  it('moves a person only once they confirm the new Partner', async () => {
    const first = await partner();
    const next = await partner();
    const email = uniqueEmail();
    await submit(first.code, { email, marketingEmail: false });
    await submit(next.code, { email, marketingEmail: true });
    await submit(next.code, { email, marketingEmail: true });

    const sent = (
      await testDb.db
        .select()
        .from(notifications)
        .where(eq(notifications.recipientEmail, email))
    )
      .map((n) => (n.payload as { values: { link: string } }).values.link)
      .filter((link) => link.includes('/change-partner/'));
    // The same form again sends nothing while the first link works.
    expect(sent).toHaveLength(1);
    const token = sent[0]!.split('/change-partner/')[1]!.split('?')[0];
    expect((await overview(next.agent)).contacts).toHaveLength(0);

    // The link is no key to the data, and confirms no address.
    expect(
      (await gql(anonymous(), OPEN_MINE, { token })).data!.openMyData,
    ).toBeNull();
    expect(
      (await gql(anonymous(), CONFIRM, { token })).data!.confirmContactEmail,
    ).toBe(false);
    expect(
      (await gql(anonymous(), OFFER, { token })).data!.caretakerChange,
    ).not.toBeNull();

    for (let click = 0; click < 2; click++) {
      expect(
        (await gql(anonymous(), ACCEPT_CHANGE, { token })).data!
          .acceptCaretakerChange,
      ).toBe(true);
    }
    const [moved] = (await overview(next.agent)).contacts;
    expect(moved).toMatchObject({ firstName: 'Jan' });
    const card = (await gql(next.agent, OPEN_CARD, { id: moved.id })).data!
      .openContact;
    expect(card.consents.map((c: { kind: string }) => c.kind)).toContain(
      'MARKETING_EMAIL',
    );
    expect((await overview(first.agent)).contacts).toHaveLength(0);
    const left = (
      await gql(first.agent, '{ contactsOverview { departures { name } } }')
    ).data!.contactsOverview.departures;
    expect(left).toEqual([{ name: 'Jan Gość' }]);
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

  it('locks the phone for a guest until the Partner unlocks it', async () => {
    const { agent, code } = await partner();
    const email = uniqueEmail();
    expect((await gql(agent, START_GUEST)).errors).toBeUndefined();

    // Everything of the Partner's is closed, on the server.
    expect(errorOf(await gql(agent, MINE))).toMatchObject({
      code: 'UNAUTHENTICATED',
    });
    const state = (await gql(agent, GUEST_STATE)).data!;
    expect(state).toMatchObject({
      viewer: null,
      guestLocked: true,
      guestMode: { passkey: false },
    });

    const { code: _, ...input } = {
      code,
      firstName: 'Ala',
      lastName: 'Gość',
      email,
      phone: '+48 600 100 300',
      locale: 'pl',
      ageConfirmed: true,
      accepted: true,
      marketingEmail: false,
      marketingPartner: false,
      textIds: await textIds(code),
    };
    expect((await gql(agent, SUBMIT_GUEST, { input })).errors).toBeUndefined();

    expect(
      errorOf(await gql(agent, UNLOCK, { password: 'wrong password 1' })),
    ).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(errorOf(await gql(agent, MINE))).toMatchObject({
      code: 'UNAUTHENTICATED',
    });

    expect(
      (await gql(agent, UNLOCK, { password: TEST_PASSWORD })).errors,
    ).toBeUndefined();
    expect((await overview(agent)).contacts).toMatchObject([
      { firstName: 'Ala' },
    ]);
    const [saved] = await testDb.db
      .select({ channel: consents.channel })
      .from(consents)
      .innerJoin(contacts, eq(consents.contactId, contacts.id))
      .where(eq(contacts.email, email))
      .limit(1);
    expect(saved?.channel).toBe('FORM_GUEST');
  });

  it('keeps the guest mutations for a locked session, which may sign out', async () => {
    const { agent } = await partner();
    for (const other of [anonymous(), agent]) {
      expect(
        errorOf(await gql(other, UNLOCK, { password: TEST_PASSWORD })),
      ).toMatchObject({ code: 'UNAUTHENTICATED' });
    }
    await gql(agent, START_GUEST);
    expect((await gql(agent, END_GUEST)).errors).toBeUndefined();
    expect((await gql(agent, GUEST_STATE)).data).toMatchObject({
      viewer: null,
      guestLocked: false,
    });
  });

  const mailTo = (email: string) =>
    testDb.db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientEmail, email));
  const tokenIn = (row: { payload: unknown }) =>
    new URL((row.payload as { values: { link: string } }).values.link).pathname
      .split('/')
      .pop()!;

  it('thanks the guest with a link that confirms the address', async () => {
    const { agent, code } = await partner();
    const email = uniqueEmail();
    await submit(code, { email, locale: 'de' });
    await submit(code, { email, locale: 'de' });

    const sent = await mailTo(email);
    // Repeating the form sends nothing more.
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'contactMessage', locale: 'de' });

    const confirm = async (token: string) =>
      (await gql(anonymous(), CONFIRM, { token })).data!.confirmContactEmail;
    expect(await confirm('nonsense')).toBe(false);
    expect(await confirm(tokenIn(sent[0]!))).toBe(true);
    expect(await confirm(tokenIn(sent[0]!))).toBe(true);
    expect((await overview(agent)).contacts).toHaveLength(1);
    const [row] = await testDb.db
      .select()
      .from(contacts)
      .where(eq(contacts.email, email));
    expect(row?.confirmedAt).toBeInstanceOf(Date);
  });

  it('tells a quickly entered person, and forgets a removed address', async () => {
    const { agent } = await partner();
    const email = uniqueEmail();
    const added = await gql(agent, CREATE, {
      input: {
        firstName: 'Ola',
        email,
        locale: 'pl',
        stage: 'CONTACT',
        interestIds: [],
      },
    });
    const [info] = await mailTo(email);
    expect(info?.payload).toMatchObject({ values: { firstName: 'Ola' } });
    const other = uniqueEmail();
    const id = added.data!.createContact.id;
    await gql(agent, UPDATE, {
      id,
      input: {
        firstName: 'Ola',
        email: other,
        locale: 'pl',
        stage: 'CONTACT',
        interestIds: [],
      },
    });
    expect(await mailTo(email)).toEqual([]);
    expect(await mailTo(other)).toHaveLength(1);

    expect(await mailTo(email)).toEqual([]);
    await gql(agent, DELETE, { id });
    expect(await mailTo(other)).toEqual([]);

    // One click keeps an entry (decision 156).
    const kept = uniqueEmail();
    await gql(agent, CREATE, {
      input: {
        firstName: 'Ela',
        email: kept,
        locale: 'pl',
        stage: 'CONTACT',
        interestIds: [],
      },
    });
    const [link] = await mailTo(kept);
    const clicked = await gql(anonymous(), CONFIRM, { token: tokenIn(link!) });
    expect(clicked.data!.confirmContactEmail).toBe(true);
  });

  const linkToken = async (email: string): Promise<string> => {
    const rows = await mailTo(email);
    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return tokenIn(rows[0]!);
  };
  const stored = async (email: string) =>
    (
      await testDb.db.select().from(contacts).where(eq(contacts.email, email))
    )[0];

  it('opens a person their own record through an e-mailed link', async () => {
    const { agent, code } = await partner();
    const email = uniqueEmail();
    await submit(code, { email });

    const unknown = uniqueEmail();
    expect(
      (await gql(anonymous(), REQUEST, { email: unknown })).data,
    ).toMatchObject({ requestMyDataLink: true });
    expect(await mailTo(unknown)).toEqual([]);

    // The thank-you link confirms and does nothing else.
    const confirmation = await linkToken(email);
    expect(
      (await gql(anonymous(), OPEN_MINE, { token: confirmation })).data!
        .openMyData,
    ).toBeNull();

    await testDb.db
      .delete(notifications)
      .where(eq(notifications.recipientEmail, email));
    await gql(anonymous(), REQUEST, { email });
    const token = await linkToken(email);
    const mine = (await gql(anonymous(), OPEN_MINE, { token })).data!
      .openMyData;
    expect(mine).toMatchObject({
      firstName: 'Jan',
      needsAcceptance: false,
      consents: [
        { kind: 'MARKETING_EMAIL', given: true },
        { kind: 'MARKETING_PARTNER', given: false },
      ],
    });
    expect((await stored(email))?.confirmedAt).toBeInstanceOf(Date);

    const set = async (kind: string, given: boolean) =>
      (
        await gql(anonymous(), CONSENT, {
          token,
          kind,
          given,
          accepted: false,
        })
      ).data!.setMyConsent.consents.map((c: { given: boolean }) => c.given);
    expect(await set('MARKETING_EMAIL', false)).toEqual([false, false]);
    expect(await set('MARKETING_PARTNER', true)).toEqual([false, true]);

    const input = {
      firstName: 'Janusz',
      lastName: 'Gość',
      phone: '+48 600 100 999',
      locale: 'de',
      email,
    };
    expect(
      (await gql(anonymous(), UPDATE_MINE, { token, input })).data,
    ).toMatchObject({ updateMyData: false });
    expect((await stored(email))?.firstName).toBe('Janusz');

    // A new address takes over only when its own link is opened.
    const next = uniqueEmail();
    await gql(anonymous(), UPDATE_MINE, {
      token,
      input: { ...input, email: next },
    });
    expect(await stored(next)).toBeUndefined();
    const moved = await linkToken(next);
    expect(
      (await gql(anonymous(), OPEN_MINE, { token: moved })).data!.openMyData,
    ).toMatchObject({ email: next });
    expect(await stored(email)).toBeUndefined();
    expect(
      (await gql(anonymous(), OPEN_MINE, { token })).data!.openMyData,
    ).toBeNull();

    const id = (await stored(next))!.id;
    await gql(anonymous(), DELETE_MINE, { token: moved });
    const [gone] = await testDb.db
      .select()
      .from(contacts)
      .where(eq(contacts.id, id));
    expect(gone).toMatchObject({ email: null, firstName: null, phone: null });
    expect(await mailTo(next)).toEqual([]);
    expect((await overview(agent)).formNotices).toMatchObject([
      { kind: 'SELF_DELETED', name: '' },
    ]);
    expect(
      errorOf(await gql(anonymous(), DELETE_MINE, { token: moved })),
    ).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('asks a quickly entered person for age and regulations first', async () => {
    const { agent } = await partner();
    const email = uniqueEmail();
    await gql(agent, CREATE, {
      input: {
        firstName: 'Ola',
        email,
        locale: 'pl',
        stage: 'CONTACT',
        interestIds: [],
      },
    });
    await gql(anonymous(), REQUEST, { email });
    const token = await linkToken(email);
    await gql(anonymous(), OPEN_MINE, { token });

    const give = (accepted: boolean) =>
      gql(anonymous(), CONSENT, {
        token,
        kind: 'MARKETING_EMAIL',
        given: true,
        accepted,
      });
    expect(errorOf(await give(false))).toMatchObject({
      code: 'VALIDATION_FAILED',
      field: 'accepted',
    });
    expect((await give(true)).data!.setMyConsent.needsAcceptance).toBe(false);
  });

  it('warns about and then removes entries left unconfirmed', async () => {
    const { agent } = await partner();
    const retention = app.get(ContactRetentionService);
    const add = async (email: string) =>
      (
        await gql(agent, CREATE, {
          input: {
            firstName: 'Ola',
            email,
            locale: 'pl',
            stage: 'CONTACT',
            interestIds: [],
          },
        })
      ).data!.createContact.id as string;
    const age = (id: string, days: number) =>
      testDb.db
        .update(contacts)
        .set({ createdAt: new Date(Date.now() - days * 86_400_000) })
        .where(eq(contacts.id, id));
    const email = uniqueEmail();
    const old = await add(email);
    const soon = await add(uniqueEmail());
    const kept = await add(uniqueEmail());
    await age(old, 31);
    await age(soon, 24);
    await age(kept, 31);
    await testDb.db
      .update(contacts)
      .set({ confirmedAt: new Date() })
      .where(eq(contacts.id, kept));

    const { contacts: list } = (
      await gql(
        agent,
        '{ contactsOverview { contacts { id deletionInDays } } }',
      )
    ).data!.contactsOverview;
    expect(list).toEqual(
      expect.arrayContaining([
        { id: soon, deletionInDays: 6 },
        { id: kept, deletionInDays: null },
      ]),
    );

    await retention.runOnce();
    expect(
      (await overview(agent)).contacts.map((c: { id: string }) => c.id).sort(),
    ).toEqual([soon, kept].sort());
    expect(await mailTo(email)).toEqual([]);
    expect(await retention.runOnce()).toBe(0);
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
