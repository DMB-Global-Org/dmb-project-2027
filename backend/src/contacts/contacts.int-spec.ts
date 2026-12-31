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
  createSuperAdmin,
  TEST_PASSWORD,
  uniqueEmail,
} from '../../test/support/fixtures.js';
import { orgTables } from '../db/org/org-tables.js';
import { createTestDb, type TestDb } from '../../test/support/test-db.js';
import {
  appSettings,
  auditLog,
  consents,
  consentTexts,
  contactKeys,
  contacts,
  partnerRuleAcceptances,
} from '../db/schema/index.js';

const LOGIN = `mutation ($email: String!, $password: String!) {
  login(email: $email, password: $password) { id }
}`;
const FIELDS = `id firstName email phone stage inherited interestIds caretakerName`;
const OVERVIEW = `{ contactsOverview { canCreate ready rulesPublished
  rulesToAccept { id } interests { id active } contacts { ${FIELDS} } } }`;
const ACCEPT =
  'mutation ($textId: ID!) { acceptPartnerRules(textId: $textId) }';
const CREATE = `mutation ($input: ContactInput!) {
  createContact(input: $input) { ${FIELDS} } }`;
const OPEN = `mutation ($id: ID!) { openContact(id: $id) {
  contact { ${FIELDS} } infoMessage canDelete } }`;
const UPDATE = `mutation ($id: ID!, $input: ContactInput!) {
  updateContact(id: $id, input: $input) { ${FIELDS} } }`;
const INVITE = `mutation ($id: ID!, $partnerNumber: String!, $partnerCountry: String!) {
  inviteContact(id: $id, partnerNumber: $partnerNumber, partnerCountry: $partnerCountry) }`;
const INVITE_PARTNER = `mutation ($input: CreateInvitationInput!) {
  createInvitation(input: $input) { url } }`;
const REGISTER = `mutation ($input: RegisterInput!) {
  register(input: $input) { id } }`;
const DEPARTURES = `{ contactsOverview { departures { id name } } }`;
const DISMISS = 'mutation ($id: ID!) { dismissContactDeparture(id: $id) }';
const EVENTS = `mutation ($id: ID!) { openContact(id: $id) {
  canAddEvent events { id kind happenedOn testConsent partnerName canChange } } }`;
const ADD_EVENT = `mutation ($contactId: ID!, $input: ContactEventInput!) {
  addContactEvent(contactId: $contactId, input: $input) }`;
const UPDATE_EVENT = `mutation ($id: ID!, $input: ContactEventInput!) {
  updateContactEvent(id: $id, input: $input) }`;
const DELETE_EVENT = 'mutation ($id: ID!) { deleteContactEvent(id: $id) }';
const DELETE = 'mutation ($id: ID!) { deleteContact(id: $id) }';
const REMOVE = 'mutation ($id: ID!) { removeAccountFromStructure(id: $id) }';

const person = (over: object = {}) => ({
  firstName: 'Ola',
  email: uniqueEmail(),
  locale: 'de',
  ...over,
});
const uniquePhone = () =>
  `+48${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`;

describe('contacts (integration)', () => {
  let app: INestApplication;
  let testDb: TestDb;

  const agentFor = async (email: string): Promise<Agent> => {
    const agent = request.agent(app.getHttpServer());
    const body = await gql(agent, LOGIN, { email, password: TEST_PASSWORD });
    expect(body.errors).toBeUndefined();
    return agent;
  };
  const overview = async (agent: Agent) =>
    (await gql(agent, OVERVIEW)).data!.contactsOverview;

  /** A Partner under a Platinum root, with the rules accepted. */
  const partner = async (accept = true) => {
    const { org, root } = await createOrgWithRoot(testDb);
    const member = await createPartner(testDb, org, {
      recommenderId: root.accountId,
    });
    const agent = await agentFor(member.email);
    if (accept) {
      const { rulesToAccept } = await overview(agent);
      await gql(agent, ACCEPT, { textId: rulesToAccept.id });
    }
    return { org, root, member, agent };
  };
  const create = async (agent: Agent, input: object) =>
    gql(agent, CREATE, { input });

  beforeAll(async () => {
    testDb = createTestDb();
    app = await createTestApp();
    await testDb.db.delete(consents);
    await testDb.db.delete(partnerRuleAcceptances);
    await testDb.db.delete(consentTexts);
    await testDb.db.insert(consentTexts).values({
      kind: 'PARTNER_RULES',
      version: 1,
      content: { pl: 'zasady', de: 'Regeln', en: 'rules' },
    });
    const controller = { name: 'Testfirma', email: 'dane@example.com' };
    await testDb.db
      .insert(appSettings)
      .values({ key: 'data_controller', value: controller })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: { value: controller },
      });
  });

  afterAll(async () => {
    await app.close();
    await testDb.close();
  });

  it('keeps the history of events, for the care Partner to change', async () => {
    const { agent } = await partner();
    const other = await partner();
    const contactId = (await create(agent, person())).data!.createContact.id;
    const events = async () =>
      (await gql(agent, EVENTS, { id: contactId })).data!.openContact.events;
    const add = (who: Agent, input: object) =>
      gql(who, ADD_EVENT, { contactId, input });

    expect(
      errorOf(await add(agent, { kind: 'BOM', happenedOn: '2999-01-01' })),
    ).toMatchObject({ code: 'VALIDATION_FAILED', field: 'happenedOn' });
    expect(
      errorOf(
        await add(other.agent, { kind: 'BOM', happenedOn: '2026-01-01' }),
      ),
    ).toMatchObject({ code: 'NOT_FOUND' });

    await add(agent, { kind: 'BOM', happenedOn: '2026-01-01' });
    await add(agent, { kind: 'QMRA', happenedOn: '2026-02-01' });
    const [test, meeting] = await events();
    expect(test).toMatchObject({
      kind: 'QMRA',
      testConsent: false,
      partnerName: null,
      canChange: true,
    });
    expect(meeting.happenedOn).toBe('2026-01-01');

    const input = { kind: 'QMRA', happenedOn: '2026-02-01', testConsent: true };
    expect(
      errorOf(await gql(other.agent, UPDATE_EVENT, { id: test.id, input })),
    ).toMatchObject({ code: 'NOT_FOUND' });
    await gql(agent, UPDATE_EVENT, { id: test.id, input });
    await gql(agent, DELETE_EVENT, { id: meeting.id });
    expect(await events()).toMatchObject([{ testConsent: true }]);
  });

  it('hands a contact over to another Partner by e-mail', async () => {
    const giver = await partner();
    const taker = await partner();
    const unready = await partner(false);
    const contactId = (await create(giver.agent, person())).data!.createContact
      .id;
    await gql(giver.agent, ADD_EVENT, {
      contactId,
      input: { kind: 'BOM', happenedOn: '2026-01-01' },
    });
    const HAND = `mutation ($contactId: ID!, $email: String!) {
      handOverContact(contactId: $contactId, email: $email) }`;
    const hand = (who: Agent, email: string) =>
      gql(who, HAND, { contactId, email });

    for (const email of [unready.member.email, giver.member.email]) {
      expect(errorOf(await hand(giver.agent, email))).toMatchObject({
        code: 'HANDOVER_RECIPIENT',
      });
    }
    expect(errorOf(await hand(taker.agent, taker.member.email))).toMatchObject({
      code: 'NOT_FOUND',
    });

    expect(
      (await hand(giver.agent, taker.member.email)).errors,
    ).toBeUndefined();
    expect((await overview(taker.agent)).contacts).toMatchObject([
      { id: contactId },
    ]);
    const former = (
      await gql(
        giver.agent,
        '{ contactsOverview { former { id events { kind } } departures { id } } }',
      )
    ).data!.contactsOverview;
    expect(former).toEqual({
      former: [{ id: contactId, events: [{ kind: 'BOM' }] }],
      departures: [],
    });
  });

  it("lets the Platinum pass on a blocked Partner's contacts", async () => {
    const { org, root, member, agent } = await partner();
    const platinum = await agentFor(root.email);
    const { rulesToAccept } = await overview(platinum);
    await gql(platinum, ACCEPT, { textId: rulesToAccept.id });
    const contactId = (await create(agent, person())).data!.createContact.id;
    const QUERY = `query ($accountId: ID!) {
      reassignableContacts(accountId: $accountId) {
        contacts { id } recipients { id } } }`;
    const list = async () =>
      (await gql(platinum, QUERY, { accountId: member.accountId })).data!
        .reassignableContacts;
    expect(await list()).toBeNull();

    await testDb.db
      .update(orgTables(org).partners)
      .set({ state: 'DEACTIVATED' })
      .where(eq(orgTables(org).partners.accountId, member.accountId));
    expect(await list()).toEqual({
      contacts: [{ id: contactId }],
      recipients: [{ id: root.accountId }],
    });
    const done = await gql(
      platinum,
      `mutation ($accountId: ID!, $contactIds: [ID!]!, $recipientId: ID!) {
        reassignContacts(accountId: $accountId, contactIds: $contactIds, recipientId: $recipientId) }`,
      {
        accountId: member.accountId,
        contactIds: [contactId],
        recipientId: root.accountId,
      },
    );
    expect(done.errors).toBeUndefined();
    expect((await overview(platinum)).contacts).toMatchObject([
      { id: contactId },
    ]);
  });

  it('wants the rules accepted before the first contact', async () => {
    const { agent } = await partner(false);
    expect(errorOf(await create(agent, person()))).toMatchObject({
      code: 'FORBIDDEN',
      reason: 'rules_not_accepted',
    });

    const { rulesToAccept } = await overview(agent);
    await gql(agent, ACCEPT, { textId: rulesToAccept.id });
    expect((await overview(agent)).rulesToAccept).toBeNull();
    expect((await create(agent, person())).errors).toBeUndefined();
  });

  it('keeps a quick entry with a phone only and offers the message', async () => {
    const { agent } = await partner();
    const phone = uniquePhone();
    const added = (
      await create(agent, { firstName: 'Ola', phone, locale: 'de' })
    ).data!.createContact;
    expect(added).toMatchObject({ phone, email: null, stage: 'CONTACT' });

    const card = (await gql(agent, OPEN, { id: added.id })).data!.openContact;
    expect(card.infoMessage).toContain('Hallo Ola');
    expect(card.infoMessage).toContain('Testfirma');
    expect(card.canDelete).toBe(true);
  });

  it('wants an e-mail or a phone', async () => {
    const { agent } = await partner();
    const body = await create(agent, { firstName: 'Ola', locale: 'pl' });
    expect(errorOf(body)).toMatchObject({
      code: 'VALIDATION_FAILED',
      field: 'email',
    });
  });

  it("hides another Partner's contact", async () => {
    const first = await partner();
    const second = await partner();
    const email = uniqueEmail();
    const { id } = (await create(first.agent, person({ email }))).data!
      .createContact;

    expect((await overview(second.agent)).contacts).toEqual([]);
    for (const [query, variables] of [
      [OPEN, { id }],
      [UPDATE, { id, input: person() }],
      [DELETE, { id }],
    ] as const) {
      expect(errorOf(await gql(second.agent, query, variables))).toMatchObject({
        code: 'NOT_FOUND',
      });
    }
    // Their own duplicate is linked to; somebody else's is only reported.
    const mine = errorOf(await create(first.agent, person({ email })));
    expect(mine).toMatchObject({ code: 'CONTACT_EXISTS', id });
    const theirs = errorOf(await create(second.agent, person({ email })));
    expect(theirs).toMatchObject({ code: 'CONTACT_EXISTS' });
    expect(theirs?.id).toBeUndefined();
  });

  it("refuses a Partner's e-mail and asks about a known phone", async () => {
    const { agent, root } = await partner();
    expect(
      errorOf(await create(agent, person({ email: root.email }))),
    ).toMatchObject({ code: 'CONTACT_IS_PARTNER' });

    const phone = uniquePhone();
    await create(agent, person({ phone }));
    expect(errorOf(await create(agent, person({ phone })))).toMatchObject({
      code: 'PHONE_KNOWN',
    });
    const anyway = await create(agent, person({ phone, confirmPhone: true }));
    expect(anyway.errors).toBeUndefined();
  });

  it('updates the card with interests and stage', async () => {
    const { agent } = await partner();
    const { interests } = await overview(agent);
    const { id } = (await create(agent, person())).data!.createContact;
    const updated = await gql(agent, UPDATE, {
      id,
      input: person({ stage: 'CUSTOMER', interestIds: [interests[0].id] }),
    });
    expect(updated.data!.updateContact).toMatchObject({
      stage: 'CUSTOMER',
      interestIds: [interests[0].id],
    });
  });

  it('takes customer numbers from SLOS countries only', async () => {
    const { agent } = await partner();
    const { id } = (await create(agent, person())).data!.createContact;
    const update = (amwayCustomerCountry: string) =>
      gql(agent, UPDATE, {
        id,
        input: person({ amwayCustomerNumber: '1234567', amwayCustomerCountry }),
      });

    expect(errorOf(await update('DE'))).toMatchObject({
      code: 'VALIDATION_FAILED',
      field: 'amwayCustomerCountry',
    });
    expect((await update('CZ')).errors).toBeUndefined();

    // Amway itself asks for an e-mail (decision 155).
    const phoneOnly = await gql(agent, UPDATE, {
      id,
      input: person({
        email: null,
        phone: '+48 600 123 123',
        amwayCustomerNumber: '1234567',
        amwayCustomerCountry: 'CZ',
      }),
    });
    expect(errorOf(phoneOnly)).toMatchObject({
      code: 'VALIDATION_FAILED',
      field: 'email',
    });
  });

  it('logs no plain data and drops the key with a deleted entry', async () => {
    const { agent } = await partner();
    const email = uniqueEmail();
    const { id } = (await create(agent, person({ email }))).data!.createContact;
    await gql(agent, DELETE, { id });

    const entries = await testDb.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.subjectContactId, id));
    expect(entries.map((e) => e.action).sort()).toEqual([
      'contact.create',
      'contact.delete',
    ]);
    expect(JSON.stringify(entries)).not.toContain(email);
    await expect(
      testDb.db.select().from(contactKeys).where(eq(contactKeys.contactId, id)),
    ).resolves.toEqual([]);
  });

  it('keeps a confirmed record for the person or the SuperAdministrator', async () => {
    const { agent } = await partner();
    const { id } = (await create(agent, person())).data!.createContact;
    await testDb.db
      .update(contacts)
      .set({ confirmedAt: new Date() })
      .where(eq(contacts.id, id));

    expect(errorOf(await gql(agent, DELETE, { id }))).toMatchObject({
      reason: 'contact_confirmed',
    });
    expect(
      errorOf(await gql(agent, UPDATE, { id, input: person() })),
    ).toMatchObject({ code: 'EMAIL_LOCKED' });

    const admin = await agentFor((await createSuperAdmin(testDb)).email);
    const seen = (await gql(admin, OPEN, { id })).data!.openContact;
    expect(seen.infoMessage).toBeNull();
    expect(seen.contact.caretakerName).not.toBeNull();
    expect((await gql(admin, DELETE, { id })).errors).toBeUndefined();

    const [row] = await testDb.db
      .select()
      .from(contacts)
      .where(eq(contacts.id, id));
    expect(row).toMatchObject({ firstName: null, email: null, phone: null });
    expect((await overview(agent)).contacts).toEqual([]);
  });

  const register = (url: string, email: string, partnerNumber: string) =>
    gql(request.agent(app.getHttpServer()), REGISTER, {
      input: {
        token: url.split('/').pop(),
        email,
        password: TEST_PASSWORD,
        passwordConfirmation: TEST_PASSWORD,
        partnerNumber,
      },
    });
  const newNumber = () => String(Math.floor(1e9 + Math.random() * 8e9));

  it('turns a contact into a Partner through a registration link', async () => {
    const { agent } = await partner();
    // A phone-only record: the link itself says which contact it is.
    const added = (
      await create(agent, {
        firstName: 'Ola',
        phone: uniquePhone(),
        locale: 'pl',
      })
    ).data!.createContact;
    const number = newNumber();
    const link = await gql(agent, INVITE, {
      id: added.id,
      partnerNumber: number,
      partnerCountry: 'PL',
    });
    expect(link.errors).toBeUndefined();

    const done = await register(
      link.data!.inviteContact,
      uniqueEmail(),
      number,
    );
    expect(done.errors).toBeUndefined();
    const [mine] = (await overview(agent)).contacts;
    expect(mine).toMatchObject({ id: added.id, stage: 'PARTNER' });
    expect(errorOf(await gql(agent, DELETE, { id: added.id }))).toMatchObject({
      reason: 'contact_confirmed',
    });
  });

  it('moves a contact who chose another sponsor, leaving only a note', async () => {
    const first = await partner();
    const second = await partner();
    const email = uniqueEmail();
    const { id } = (await create(first.agent, person({ email }))).data!
      .createContact;

    const link = await gql(second.agent, INVITE_PARTNER, {
      input: { kind: 'PARTNER', recipientEmail: email },
    });
    await register(link.data!.createInvitation.url, email, newNumber());

    expect((await overview(first.agent)).contacts).toEqual([]);
    expect((await overview(second.agent)).contacts[0]).toMatchObject({
      id,
      stage: 'PARTNER',
    });
    const notes = async () =>
      (await gql(first.agent, DEPARTURES)).data!.contactsOverview.departures;
    const [note] = await notes();
    expect(note.name).toBe('Ola');
    await gql(first.agent, DISMISS, { id: note.id });
    expect(await notes()).toEqual([]);
  });

  it("passes a removed account's contacts to its sponsor", async () => {
    const { agent, member, root } = await partner();
    const { id } = (await create(agent, person())).data!.createContact;

    const platinum = await agentFor(root.email);
    const removed = await gql(platinum, REMOVE, { id: member.accountId });
    expect(removed.errors).toBeUndefined();

    const [mine] = (await overview(platinum)).contacts;
    expect(mine).toMatchObject({ id, inherited: true });
    await gql(platinum, OPEN, { id });
    expect((await overview(platinum)).contacts[0].inherited).toBe(false);
  });
});
