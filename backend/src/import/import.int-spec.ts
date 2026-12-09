import { randomInt } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import {
  type Agent,
  createTestApp,
  dispatchUntil,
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
import { createTestDb, type TestDb } from '../../test/support/test-db.js';
import { orgTables } from '../db/org/org-tables.js';
import { accountSetupTokens, accounts, auditLog } from '../db/schema/index.js';
import type { MailMessage } from '../mail/mail.types.js';

const LOGIN = `mutation ($email: String!, $password: String!) {
  login(email: $email, password: $password) { id }
}`;
const ROWS = `rows { line partnerNumber sponsorNumber country firstName lastName
  email phone skip placement recommenderNumber recommenderId } created skipped`;
const PREVIEW = `query ($csv: String!, $anchorId: ID!) {
  previewStructureImport(csv: $csv, anchorId: $anchorId) { ${ROWS} } }`;
const RUN = `mutation ($csv: String!, $anchorId: ID!) {
  runStructureImport(csv: $csv, anchorId: $anchorId) { ${ROWS} } }`;
const NODE = `id state awaitingSetup setupLinkSentAt setupLinkExpiresAt allowedActions recommenderId`;
const SEND = `mutation ($ids: [ID!]!) { sendAccountSetupLinks(ids: $ids) { ${NODE} } }`;
const ACCOUNT = `query ($id: ID!) { account(id: $id) { ${NODE} } }`;
const SETUP_PREVIEW = `query ($token: String!) { accountSetup(token: $token) { email expiresAt } }`;
const SETUP = `mutation ($input: CompleteAccountSetupInput!) {
  completeAccountSetup(input: $input) { id } }`;
const PROFILE = `mutation ($input: UpdateProfileInput!) {
  updateMyProfile(input: $input) { profileCompletedAt } }`;
const ACTIVATE = `mutation ($id: ID!) { activateAccount(id: $id) { state } }`;
const NEW_PASSWORD = 'a brand new password';

const number = () => String(randomInt(100_000_000, 999_999_999));

/** A made-up export in the Amway format; people are [number, sponsor, country, email]. */
function exportOf(people: [string, string, string, string][]): string {
  const header =
    '"Poziom PA","Numer PA osoby rekomendującej","Numer PA","Kraj","Nazwisko","Telefon","E-mail","Adres"';
  const lines = people.map(
    ([num, sponsor, country, email], i) =>
      `"1","'${sponsor}","'${num}","'${country}","'OSOBA, TESTOWA ${i}","'Główny: +48 600 100 ${String(100 + i)}","'${email}","'ul. Testowa ${i}"`,
  );
  return [
    '﻿"Amway","POUFNE"',
    '"Okres przyznania premii","202612"',
    header,
    ...lines,
  ].join('\r\n');
}

describe('structure import and the link to set a password (integration, decision 96)', () => {
  let app: INestApplication;
  let testDb: TestDb;
  const mailbox: MailMessage[] = [];

  const agentFor = async (
    email: string,
    password = TEST_PASSWORD,
  ): Promise<Agent> => {
    const agent = request.agent(app.getHttpServer());
    const body = await gql(agent, LOGIN, { email, password });
    expect(body.errors).toBeUndefined();
    return agent;
  };

  /**
   * The file of the example: me (sponsor unknown to the application), a
   * German number of mine, my partner and her two partners.
   */
  function sampleFile() {
    const me = { number: number(), email: uniqueEmail() };
    const sylwia = { number: number(), email: uniqueEmail() };
    const b = { number: number(), email: uniqueEmail() };
    const c = { number: number(), email: uniqueEmail() };
    const csv = exportOf([
      [me.number, number(), 'Polska', me.email],
      [number(), number(), 'Niemcy', me.email],
      [sylwia.number, me.number, 'Polska', sylwia.email],
      [b.number, sylwia.number, 'Polska', b.email],
      [c.number, sylwia.number, 'Polska', c.email],
    ]);
    return { csv, me, sylwia, b, c };
  }

  const accountOf = async (partnerNumber: string) => {
    const [row] = await testDb.db
      .select()
      .from(accounts)
      .where(eq(accounts.partnerNumber, partnerNumber));
    return row;
  };

  const partnerOf = async (org: string, id: string) => {
    const { partners } = orgTables(org);
    const [row] = await testDb.db
      .select()
      .from(partners)
      .where(eq(partners.accountId, id));
    return row!;
  };

  const linkFrom = (to: string) => {
    const mail = mailbox.filter((m) => m.to === to).at(-1);
    return mail?.text.match(/\/setup\/([A-Za-z0-9_-]+)/)?.[1];
  };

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

  it('previews the plan without saving anything', async () => {
    const { root } = await createOrgWithRoot(testDb, { partnerCountry: 'PL' });
    const { csv, me, sylwia, b } = sampleFile();

    const body = await gql(await agentFor(root.email), PREVIEW, {
      csv,
      anchorId: root.accountId,
    });

    expect(body.errors).toBeUndefined();
    const plan = body.data!.previewStructureImport;
    expect(plan).toMatchObject({ created: 4, skipped: 1 });
    const byNumber = (n: string) =>
      plan.rows.find((r: { partnerNumber: string }) => r.partnerNumber === n);
    expect(byNumber(me.number)).toMatchObject({
      placement: 'ANCHOR',
      recommenderId: root.accountId,
      firstName: 'Testowa 0',
      lastName: 'Osoba',
      phone: '+48600100100',
    });
    expect(byNumber(sylwia.number)).toMatchObject({
      placement: 'FILE',
      recommenderNumber: me.number,
    });
    expect(byNumber(b.number)).toMatchObject({
      placement: 'FILE',
      recommenderNumber: sylwia.number,
    });
    expect(plan.rows.at(-1)).toMatchObject({
      country: 'DE',
      skip: 'country_not_allowed',
    });
    // Parents come before their downline.
    const order = plan.rows.map(
      (r: { partnerNumber: string }) => r.partnerNumber,
    );
    expect(order.indexOf(me.number)).toBeLessThan(order.indexOf(sylwia.number));
    expect(order.indexOf(sylwia.number)).toBeLessThan(order.indexOf(b.number));
    expect(await accountOf(me.number)).toBeUndefined();
  });

  it('creates the tree without passwords and logs it; a second import creates nothing', async () => {
    const { org, root } = await createOrgWithRoot(testDb, {
      partnerCountry: 'PL',
    });
    const { csv, me, sylwia, b, c } = sampleFile();
    const agent = await agentFor(root.email);

    const body = await gql(agent, RUN, { csv, anchorId: root.accountId });

    expect(body.errors).toBeUndefined();
    expect(body.data!.runStructureImport).toMatchObject({
      created: 4,
      skipped: 1,
    });
    const meRow = (await accountOf(me.number))!;
    const sylwiaRow = (await accountOf(sylwia.number))!;
    expect(meRow).toMatchObject({
      passwordHash: null,
      orgSchema: org,
      partnerCountry: 'PL',
    });
    expect(await partnerOf(org, meRow.id)).toMatchObject({
      recommenderId: root.accountId,
      invitedById: root.accountId,
      role: 'GENERAL',
      state: 'PENDING_ACTIVATION',
      profileCompletedAt: null,
      consentsAcceptedAt: null,
    });
    expect((await partnerOf(org, sylwiaRow.id)).recommenderId).toBe(meRow.id);
    for (const person of [b, c]) {
      const row = (await accountOf(person.number))!;
      expect((await partnerOf(org, row.id)).recommenderId).toBe(sylwiaRow.id);
    }
    const imports = await testDb.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, 'account.import'),
          eq(auditLog.actorAccountId, root.accountId),
        ),
      );
    expect(imports).toHaveLength(4);
    // The summary entry counts the skipped rows by reason, without personal data.
    const [summary] = await testDb.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, 'structure.import'),
          eq(auditLog.actorAccountId, root.accountId),
        ),
      );
    expect(summary!.after).toMatchObject({
      created: 4,
      skipped: 1,
      skippedByReason: { country_not_allowed: 1 },
    });

    // Nobody can log in yet: there is no password.
    const login = await gql(request(app.getHttpServer()), LOGIN, {
      email: me.email,
      password: TEST_PASSWORD,
    });
    expect(errorOf(login)?.code).toBe('INVALID_CREDENTIALS');

    const again = await gql(agent, RUN, { csv, anchorId: root.accountId });
    expect(again.data!.runStructureImport).toMatchObject({
      created: 0,
      skipped: 5,
    });
    expect(
      again.data!.runStructureImport.rows.filter(
        (r: { skip: string }) => r.skip === 'partner_number_taken',
      ),
    ).toHaveLength(4);
  });

  it('places people under an existing account with the sponsor number', async () => {
    const { org, root } = await createOrgWithRoot(testDb);
    const sponsorNumber = number();
    const sponsor = await createPartner(testDb, org, {
      recommenderId: root.accountId,
      partnerNumber: sponsorNumber,
    });
    const newcomer = { number: number(), email: uniqueEmail() };

    const body = await gql(await agentFor(root.email), RUN, {
      csv: exportOf([
        [newcomer.number, sponsorNumber, 'Polska', newcomer.email],
      ]),
      anchorId: root.accountId,
    });

    expect(body.data!.runStructureImport.rows[0]).toMatchObject({
      placement: 'EXISTING',
      recommenderId: sponsor.accountId,
    });
    const row = (await accountOf(newcomer.number))!;
    expect((await partnerOf(org, row.id)).recommenderId).toBe(
      sponsor.accountId,
    );
  });

  it('skips the first row when it is the person the import is for and keeps their downline under them', async () => {
    const { org, root } = await createOrgWithRoot(testDb);
    const anchorNumber = number();
    const anchor = await createPartner(testDb, org, {
      recommenderId: root.accountId,
      partnerNumber: anchorNumber,
    });
    const child = { number: number(), email: uniqueEmail() };
    const stranger = { number: anchorNumber, email: uniqueEmail() };

    const body = await gql(await agentFor(root.email), RUN, {
      csv: exportOf([
        [anchorNumber, number(), 'Polska', uniqueEmail()],
        [child.number, anchorNumber, 'Polska', child.email],
        // The same number further down is not the first row: a duplicate.
        [stranger.number, child.number, 'Polska', stranger.email],
      ]),
      anchorId: anchor.accountId,
    });

    const rows = body.data!.runStructureImport.rows as {
      skip: string | null;
      recommenderId: string | null;
    }[];
    expect(rows.map((r) => r.skip)).toEqual([
      null,
      'anchor_itself',
      'partner_number_taken',
    ]);
    const created = (await accountOf(child.number))!;
    expect((await partnerOf(org, created.id)).recommenderId).toBe(
      anchor.accountId,
    );
  });

  it('lets an ordinary partner import under themselves, not outside their downline', async () => {
    const { org, root } = await createOrgWithRoot(testDb);
    const a = await createPartner(testDb, org, {
      recommenderId: root.accountId,
    });
    const b = await createPartner(testDb, org, {
      recommenderId: root.accountId,
    });
    const agent = await agentFor(a.email);
    const csv = exportOf([[number(), number(), 'Polska', uniqueEmail()]]);

    const own = await gql(agent, PREVIEW, { csv, anchorId: a.accountId });
    expect(own.errors).toBeUndefined();
    expect(
      errorOf(await gql(agent, PREVIEW, { csv, anchorId: b.accountId }))?.code,
    ).toBe('NOT_FOUND');
    expect(
      errorOf(await gql(agent, PREVIEW, { csv, anchorId: root.accountId }))
        ?.code,
    ).toBe('NOT_FOUND');
  });

  it('refuses a file that is not an Amway export', async () => {
    const { root } = await createOrgWithRoot(testDb);
    const body = await gql(await agentFor(root.email), PREVIEW, {
      csv: 'name,email\nAnna,a@b.pl\n',
      anchorId: root.accountId,
    });
    expect(errorOf(body)?.code).toBe('IMPORT_FILE_INVALID');
  });

  it('sends the link, sets the password, and then profile and activation work as usual', async () => {
    const { org, root } = await createOrgWithRoot(testDb, {
      partnerCountry: 'PL',
    });
    const { csv, me, sylwia } = sampleFile();
    const platinum = await agentFor(root.email);
    await gql(platinum, RUN, { csv, anchorId: root.accountId });
    const meId = (await accountOf(me.number))!.id;
    const sylwiaId = (await accountOf(sylwia.number))!.id;

    const before = await gql(platinum, ACCOUNT, { id: meId });
    expect(before.data!.account).toMatchObject({
      awaitingSetup: true,
      setupLinkSentAt: null,
    });
    expect(before.data!.account.allowedActions).toContain('SEND_ACCOUNT_SETUP');
    expect(before.data!.account.allowedActions).not.toContain('ACTIVATE');

    // The first link is replaced by the second one.
    await gql(platinum, SEND, { ids: [meId] });
    await dispatchUntil(app, () => linkFrom(me.email) !== undefined);
    const first = linkFrom(me.email)!;
    const sent = await gql(platinum, SEND, { ids: [meId] });
    expect(sent.errors).toBeUndefined();
    expect(sent.data!.sendAccountSetupLinks[0].setupLinkSentAt).not.toBeNull();
    await dispatchUntil(app, () => linkFrom(me.email) !== first);
    const second = linkFrom(me.email)!;
    expect(second).not.toBe(first);

    const anonymous = request(app.getHttpServer());
    expect(
      (await gql(anonymous, SETUP_PREVIEW, { token: first })).data!
        .accountSetup,
    ).toBeNull();
    expect(
      (await gql(anonymous, SETUP_PREVIEW, { token: second })).data!
        .accountSetup.email,
    ).toBe(me.email);
    const stale = await gql(anonymous, SETUP, {
      input: {
        token: first,
        password: NEW_PASSWORD,
        passwordConfirmation: NEW_PASSWORD,
      },
    });
    expect(errorOf(stale)?.code).toBe('SETUP_LINK_INVALID');

    const holder = request.agent(app.getHttpServer());
    const done = await gql(holder, SETUP, {
      input: {
        token: second,
        password: NEW_PASSWORD,
        passwordConfirmation: NEW_PASSWORD,
      },
    });
    expect(done.errors).toBeUndefined();
    expect(done.data!.completeAccountSetup.id).toBe(meId);
    const reused = await gql(anonymous, SETUP, {
      input: {
        token: second,
        password: NEW_PASSWORD,
        passwordConfirmation: NEW_PASSWORD,
      },
    });
    expect(errorOf(reused)?.code).toBe('SETUP_LINK_INVALID');
    const [setupEntry] = await testDb.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, 'account.setup_complete'),
          eq(auditLog.subjectAccountId, meId),
        ),
      );
    expect(setupEntry).toBeDefined();

    // No more links once the password is set.
    expect(errorOf(await gql(platinum, SEND, { ids: [meId] }))).toMatchObject({
      code: 'FORBIDDEN',
      reason: 'invalid_state',
    });

    // Not active yet: the holder may still log in to complete the profile.
    const profile = await gql(holder, PROFILE, {
      input: {
        firstName: 'Testowa',
        lastName: 'Osoba',
        phone: '+48 600 100 100',
        acceptConsents: true,
      },
    });
    expect(profile.data!.updateMyProfile.profileCompletedAt).not.toBeNull();
    const activated = await gql(platinum, ACTIVATE, { id: meId });
    expect(activated.data!.activateAccount.state).toBe('ACTIVE');

    // Now active, the holder sends links to their own downline.
    const fromMe = await gql(await agentFor(me.email, NEW_PASSWORD), SEND, {
      ids: [sylwiaId],
    });
    expect(fromMe.errors).toBeUndefined();
    const [token] = await testDb.db
      .select()
      .from(accountSetupTokens)
      .where(eq(accountSetupTokens.accountId, sylwiaId));
    expect(token).toMatchObject({
      createdByAccountId: meId,
      consumedAt: null,
      revokedAt: null,
    });
    expect(token!.expiresAt.getTime() - token!.createdAt.getTime()).toBe(
      7 * 24 * 60 * 60 * 1000,
    );
    expect((await partnerOf(org, sylwiaId)).state).toBe('PENDING_ACTIVATION');
  });

  it('refuses a weak password, a mismatch, and an expired link', async () => {
    const { root } = await createOrgWithRoot(testDb, { partnerCountry: 'PL' });
    const person = { number: number(), email: uniqueEmail() };
    const platinum = await agentFor(root.email);
    await gql(platinum, RUN, {
      csv: exportOf([[person.number, number(), 'Polska', person.email]]),
      anchorId: root.accountId,
    });
    const id = (await accountOf(person.number))!.id;
    await gql(platinum, SEND, { ids: [id] });
    await dispatchUntil(app, () => linkFrom(person.email) !== undefined);
    const token = linkFrom(person.email)!;
    const anonymous = request(app.getHttpServer());

    expect(
      errorOf(
        await gql(anonymous, SETUP, {
          input: { token, password: 'short', passwordConfirmation: 'short' },
        }),
      ),
    ).toMatchObject({ code: 'VALIDATION_FAILED', field: 'password' });
    expect(
      errorOf(
        await gql(anonymous, SETUP, {
          input: {
            token,
            password: NEW_PASSWORD,
            passwordConfirmation: 'something else',
          },
        }),
      ),
    ).toMatchObject({
      code: 'VALIDATION_FAILED',
      field: 'passwordConfirmation',
    });

    await testDb.db
      .update(accountSetupTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(accountSetupTokens.accountId, id));
    expect(
      errorOf(
        await gql(anonymous, SETUP, {
          input: {
            token,
            password: NEW_PASSWORD,
            passwordConfirmation: NEW_PASSWORD,
          },
        }),
      )?.code,
    ).toBe('SETUP_LINK_INVALID');
  });

  it('lets a SuperAdministrator import into any organization', async () => {
    const { org, root } = await createOrgWithRoot(testDb, {
      partnerCountry: 'PL',
    });
    const admin = await createSuperAdmin(testDb);
    const person = { number: number(), email: uniqueEmail() };

    const body = await gql(await agentFor(admin.email), RUN, {
      csv: exportOf([[person.number, number(), 'Czechy', person.email]]),
      anchorId: root.accountId,
    });

    expect(body.data!.runStructureImport.created).toBe(1);
    const row = (await accountOf(person.number))!;
    expect(row).toMatchObject({ orgSchema: org, partnerCountry: 'CZ' });
  });
});
