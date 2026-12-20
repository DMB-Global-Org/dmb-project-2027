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
import {
  accountSetupTokens,
  accounts,
  auditLog,
  importWaiting,
  pendingPlacements,
} from '../db/schema/index.js';
import type { MailMessage } from '../mail/mail.types.js';

const LOGIN = `mutation ($email: String!, $password: String!) {
  login(email: $email, password: $password) { id }
}`;
const ROWS = `rows { line partnerNumber sponsorNumber country firstName lastName
  email phone skip waiting placement recommenderNumber recommenderId } created skipped waiting`;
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
const PROMOTE = `mutation ($id: ID!) { promoteAccount(id: $id) { id } }`;
const WAITING = `query { importWaiting { id firstName lastName partnerNumber partnerCountry phone reason } }`;
const INVITE_WAITING = `mutation ($id: ID!) { inviteWaiting(id: $id) { url expiresAt } }`;
const DISCARD_WAITING = `mutation ($id: ID!) { discardWaiting(id: $id) }`;
const SET_WAITING_EMAIL = `mutation ($id: ID!, $email: String!) {
  setWaitingEmail(id: $id, email: $email) }`;
const CHANGE_EMAIL = `mutation ($id: ID!, $email: String!) {
  changeAccountEmail(id: $id, email: $email) { ${NODE} } }`;
const INVITATION = `query ($token: String!) {
  invitation(token: $token) { lockedPartnerNumber lockedPartnerCountry partnerCountries } }`;
const REGISTER = `mutation ($input: RegisterInput!) { register(input: $input) { id email } }`;
const PROFILE = `mutation ($input: UpdateProfileInput!) {
  updateMyProfile(input: $input) { profileCompletedAt } }`;
const ACTIVATE = `mutation ($id: ID!) { activateAccount(id: $id) { state } }`;
const NEW_PASSWORD = 'a brand new password';

const number = () => String(randomInt(100_000_000, 999_999_999));

/** A made-up export in the Amway format; people are [number, sponsor, country, email]. */
function exportOf(people: [string, string, string, string][]): string {
  const header =
    '"Poziom PA","Numer PA osoby rekomendującej","Numer PA","Kraj","Nazwisko","Telefon","E-mail","Adres"';
  // The sponsor is written as the level (decision 109); the sponsor column is
  // filled only for the first row. A sponsor from outside the file means level 2.
  const levels = new Map<string, number>();
  const lines = people.map(([num, sponsor, country, email], i) => {
    const level = i === 0 ? 1 : (levels.get(sponsor) ?? 1) + 1;
    levels.set(num, levels.get(num) ?? level);
    return `"${level}","'${i === 0 ? sponsor : ''}","'${num}","'${country}","'OSOBA, TESTOWA ${i}","'Główny: +48 600 100 ${String(100 + i)}","'${email}","'ul. Testowa ${i}"`;
  });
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

  const accountOf2 = async (id: string) => {
    const [row] = await testDb.db
      .select()
      .from(accounts)
      .where(eq(accounts.id, id));
    return row!;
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

  describe('the sponsor from the level (decision 109)', () => {
    it('puts people under a person of a skipped country under the nearest one above', async () => {
      const { org, root } = await createOrgWithRoot(testDb);
      const a = { number: number(), email: uniqueEmail() };
      const german = number();
      const c = { number: number(), email: uniqueEmail() };

      const body = await gql(await agentFor(root.email), RUN, {
        csv: exportOf([
          [a.number, number(), 'Polska', a.email],
          [german, a.number, 'Niemcy', uniqueEmail()],
          [c.number, german, 'Polska', c.email],
        ]),
        anchorId: root.accountId,
      });

      expect(body.errors).toBeUndefined();
      expect(body.data!.runStructureImport).toMatchObject({
        created: 2,
        skipped: 1,
      });
      const aRow = (await accountOf(a.number))!;
      const cRow = (await accountOf(c.number))!;
      expect((await partnerOf(org, cRow.id)).recommenderId).toBe(aRow.id);
    });

    it('does not place anybody under an account that has the number of a skipped row', async () => {
      const { org, root } = await createOrgWithRoot(testDb);
      const shared = number();
      await createPartner(testDb, org, {
        recommenderId: root.accountId,
        partnerNumber: shared,
      });
      const a = { number: number(), email: uniqueEmail() };
      const c = { number: number(), email: uniqueEmail() };

      await gql(await agentFor(root.email), RUN, {
        csv: exportOf([
          [a.number, number(), 'Polska', a.email],
          [shared, a.number, 'Niemcy', uniqueEmail()],
          [c.number, shared, 'Polska', c.email],
        ]),
        anchorId: root.accountId,
      });

      const aRow = (await accountOf(a.number))!;
      const cRow = (await accountOf(c.number))!;
      expect((await partnerOf(org, cRow.id)).recommenderId).toBe(aRow.id);
    });

    it('refuses a file with a skipped level and creates nothing', async () => {
      const { root } = await createOrgWithRoot(testDb);
      const a = { number: number(), email: uniqueEmail() };
      const csv = exportOf([
        [a.number, number(), 'Polska', a.email],
        [number(), a.number, 'Polska', uniqueEmail()],
      ]).replace('"2",', '"4",');

      const body = await gql(await agentFor(root.email), RUN, {
        csv,
        anchorId: root.accountId,
      });

      expect(errorOf(body)?.code).toBe('IMPORT_LEVELS_INVALID');
      expect(await accountOf(a.number)).toBeUndefined();
    });
  });

  describe('the waiting room (decision 101)', () => {
    /** A file with a person without an e-mail between two people with one. */
    async function importWithWaiting() {
      const { org, root } = await createOrgWithRoot(testDb);
      const taken = uniqueEmail();
      await createPartner(testDb, org, {
        recommenderId: root.accountId,
        email: taken,
      });
      const a = { number: number(), email: uniqueEmail() };
      const w = { number: number(), email: '' };
      const c = { number: number(), email: uniqueEmail() };
      const d = { number: number(), email: taken };
      const agent = await agentFor(root.email);
      const body = await gql(agent, RUN, {
        csv: exportOf([
          [a.number, number(), 'Polska', a.email],
          [w.number, a.number, 'Polska', w.email],
          [c.number, w.number, 'Polska', c.email],
          [d.number, a.number, 'Polska', d.email],
        ]),
        anchorId: root.accountId,
      });
      expect(body.errors).toBeUndefined();
      return {
        org,
        root,
        agent,
        a,
        w,
        c,
        d,
        result: body.data!.runStructureImport,
      };
    }

    const waitingOf = async (partnerNumber: string) => {
      const [row] = await testDb.db
        .select()
        .from(importWaiting)
        .where(eq(importWaiting.partnerNumber, partnerNumber));
      return row;
    };

    it('keeps people with a missing or used e-mail out of the accounts and remembers where they belong', async () => {
      const { org, a, w, c, d, result } = await importWithWaiting();

      expect(result).toMatchObject({ created: 2, waiting: 2, skipped: 0 });
      expect(
        result.rows.map((r: { waiting: string | null }) => r.waiting),
      ).toEqual([null, null, 'email_missing', 'email_taken']);
      expect(await accountOf(w.number)).toBeUndefined();
      expect(await accountOf(d.number)).toBeUndefined();

      const aRow = (await accountOf(a.number))!;
      const cRow = (await accountOf(c.number))!;
      // C stands under the nearest account, A, and waits for W.
      expect((await partnerOf(org, cRow.id)).recommenderId).toBe(aRow.id);
      const [pending] = await testDb.db
        .select()
        .from(pendingPlacements)
        .where(eq(pendingPlacements.accountId, cRow.id));
      expect(pending).toMatchObject({ wantedSponsorNumber: w.number });
      // W waits with A as the stand-in sponsor and A as the wanted one.
      expect(await waitingOf(w.number)).toMatchObject({
        reason: 'email_missing',
        fallbackRecommenderId: aRow.id,
        wantedSponsorNumber: a.number,
      });
      expect(await waitingOf(d.number)).toMatchObject({
        reason: 'email_taken',
      });
    });

    it('does not put the same person in the waiting room twice', async () => {
      const { root, agent, w, d } = await importWithWaiting();
      const again = await gql(agent, RUN, {
        csv: exportOf([
          [w.number, number(), 'Polska', ''],
          [d.number, number(), 'Polska', uniqueEmail()],
        ]),
        anchorId: root.accountId,
      });
      expect(
        again.data!.runStructureImport.rows.map(
          (r: { skip: string | null }) => r.skip,
        ),
      ).toEqual(['partner_number_taken', 'partner_number_taken']);
    });

    it('lets the upline invite them; registration with an own e-mail puts them and their people in place', async () => {
      const { org, agent, a, w, c } = await importWithWaiting();

      const list = await gql(agent, WAITING);
      expect(list.data!.importWaiting).toHaveLength(2);
      const entry = list.data!.importWaiting.find(
        (e: { partnerNumber: string }) => e.partnerNumber === w.number,
      );
      const invite = await gql(agent, INVITE_WAITING, { id: entry.id });
      expect(invite.errors).toBeUndefined();
      const token = invite.data!.inviteWaiting.url.split('/register/')[1];

      const anon = request(app.getHttpServer());
      const preview = await gql(anon, INVITATION, { token });
      expect(preview.data!.invitation).toMatchObject({
        lockedPartnerNumber: w.number,
        lockedPartnerCountry: 'PL',
        partnerCountries: ['PL'],
      });

      // The form cannot change the number; the e-mail must be free.
      const input = {
        token,
        password: NEW_PASSWORD,
        passwordConfirmation: NEW_PASSWORD,
        partnerNumber: number(),
        country: 'PL',
      };
      const usedEmail = (await accountOf(a.number))!.email;
      const refused = await gql(anon, REGISTER, {
        input: { ...input, email: usedEmail },
      });
      expect(errorOf(refused)?.code).toBe('EMAIL_TAKEN');

      const email = uniqueEmail();
      const done = await gql(anon, REGISTER, { input: { ...input, email } });
      expect(done.errors).toBeUndefined();

      const wRow = (await accountOf(w.number))!;
      expect(wRow.email).toBe(email);
      const aRow = (await accountOf(a.number))!;
      const cRow = (await accountOf(c.number))!;
      expect((await partnerOf(org, wRow.id)).recommenderId).toBe(aRow.id);
      // The automaton moved C under W.
      expect((await partnerOf(org, cRow.id)).recommenderId).toBe(wRow.id);
      const [moved] = await testDb.db
        .select()
        .from(auditLog)
        .where(
          and(
            eq(auditLog.action, 'account.recommender.auto'),
            eq(auditLog.objectId, cRow.id),
          ),
        );
      expect(moved!.after).toMatchObject({ recommenderId: wRow.id });
      expect(
        await testDb.db
          .select()
          .from(pendingPlacements)
          .where(eq(pendingPlacements.accountId, cRow.id)),
      ).toHaveLength(0);
      expect((await waitingOf(w.number))!.consumedAccountId).toBe(wRow.id);

      // The link is used up and the entry is off the list.
      const again = await gql(anon, REGISTER, {
        input: { ...input, email: uniqueEmail() },
      });
      expect(errorOf(again)?.code).toBe('INVITATION_INVALID');
      const left = await gql(agent, WAITING);
      expect(left.data!.importWaiting).toHaveLength(1);
    });

    it('creates the account when the upline types in the e-mail, puts the person and their people in place, and sends nothing (decision 107)', async () => {
      const { org, root, agent, a, w, c } = await importWithWaiting();
      const entry = (await waitingOf(w.number))!;
      const invite = await gql(agent, INVITE_WAITING, { id: entry.id });
      const token = invite.data!.inviteWaiting.url.split('/register/')[1];
      const mailsBefore = mailbox.length;

      const email = uniqueEmail();
      const body = await gql(agent, SET_WAITING_EMAIL, {
        id: entry.id,
        email: `  ${email.toUpperCase()} `,
      });

      expect(body.errors).toBeUndefined();
      const wRow = (await accountOf(w.number))!;
      expect(body.data!.setWaitingEmail).toBe(wRow.id);
      expect(wRow).toMatchObject({
        email,
        passwordHash: null,
        orgSchema: org,
        partnerCountry: 'PL',
      });
      const aRow = (await accountOf(a.number))!;
      const cRow = (await accountOf(c.number))!;
      expect(await partnerOf(org, wRow.id)).toMatchObject({
        recommenderId: aRow.id,
        invitedById: root.accountId,
        role: 'GENERAL',
        state: 'PENDING_ACTIVATION',
      });
      expect((await partnerOf(org, cRow.id)).recommenderId).toBe(wRow.id);
      const [moved] = await testDb.db
        .select()
        .from(auditLog)
        .where(
          and(
            eq(auditLog.action, 'account.recommender.auto'),
            eq(auditLog.objectId, cRow.id),
          ),
        );
      expect(moved!.actorAccountId).toBe(root.accountId);
      expect((await waitingOf(w.number))!.consumedAccountId).toBe(wRow.id);
      // The link created earlier stops working, and no message is queued.
      expect(
        (await gql(request(app.getHttpServer()), INVITATION, { token })).data!
          .invitation,
      ).toBeNull();
      expect(mailbox).toHaveLength(mailsBefore);
      const account = await gql(agent, ACCOUNT, { id: wRow.id });
      expect(account.data!.account).toMatchObject({
        awaitingSetup: true,
        setupLinkSentAt: null,
      });
      expect(account.data!.account.allowedActions).toContain(
        'SEND_ACCOUNT_SETUP',
      );

      const again = await gql(agent, SET_WAITING_EMAIL, {
        id: entry.id,
        email: uniqueEmail(),
      });
      expect(errorOf(again)?.code).toBe('NOT_FOUND');
    });

    it('refuses an invalid or used e-mail and leaves the person waiting', async () => {
      const { agent, root, w } = await importWithWaiting();
      const entry = (await waitingOf(w.number))!;

      const invalid = await gql(agent, SET_WAITING_EMAIL, {
        id: entry.id,
        email: 'not an e-mail',
      });
      expect(errorOf(invalid)).toMatchObject({
        code: 'VALIDATION_FAILED',
        field: 'email',
      });
      const taken = await gql(agent, SET_WAITING_EMAIL, {
        id: entry.id,
        email: root.email,
      });
      expect(errorOf(taken)?.code).toBe('EMAIL_TAKEN');

      expect(await accountOf(w.number)).toBeUndefined();
      expect((await waitingOf(w.number))!.consumedAt).toBeNull();
    });

    it('a new link replaces the old one, and a discarded person cannot register', async () => {
      const { agent, w } = await importWithWaiting();
      const entry = (await waitingOf(w.number))!;
      const first = await gql(agent, INVITE_WAITING, { id: entry.id });
      const second = await gql(agent, INVITE_WAITING, { id: entry.id });
      const tokenOf = (r: typeof first) =>
        r.data!.inviteWaiting.url.split('/register/')[1] as string;
      const anon = request(app.getHttpServer());
      expect(
        (await gql(anon, INVITATION, { token: tokenOf(first) })).data!
          .invitation,
      ).toBeNull();
      expect(
        (await gql(anon, INVITATION, { token: tokenOf(second) })).data!
          .invitation,
      ).not.toBeNull();

      const discard = await gql(agent, DISCARD_WAITING, { id: entry.id });
      expect(discard.data!.discardWaiting).toBe(true);
      expect(
        (await gql(anon, INVITATION, { token: tokenOf(second) })).data!
          .invitation,
      ).toBeNull();
      expect((await gql(agent, WAITING)).data!.importWaiting).toHaveLength(1);
    });

    it('follows a promotion: entries of imports made inside the branch move to its new organization', async () => {
      const { org, root, agent } = await importWithWaiting();
      const branch = await createPartner(testDb, org, {
        recommenderId: root.accountId,
      });
      const person = { number: number(), email: '' };
      const body = await gql(agent, RUN, {
        csv: exportOf([[person.number, number(), 'Polska', person.email]]),
        anchorId: branch.accountId,
      });
      expect(body.errors).toBeUndefined();
      const before = (await waitingOf(person.number))!;
      expect(before.orgSchema).toBe(org);

      const promoted = await gql(agent, PROMOTE, { id: branch.accountId });
      expect(promoted.errors).toBeUndefined();

      const after = (await waitingOf(person.number))!;
      expect(after.orgSchema).not.toBe(org);
      expect(after.orgSchema).toBe(
        (await accountOf2(branch.accountId)).orgSchema,
      );
      // The other entries of the old organization stay where they were.
      const stay = await testDb.db
        .select()
        .from(importWaiting)
        .where(eq(importWaiting.orgSchema, org));
      expect(stay).toHaveLength(2);
    });

    it('hides the waiting room and the accounts awaiting a password from a partner below the importing upline, in the same organization', async () => {
      const { org, root, w, a } = await importWithWaiting();
      const entry = (await waitingOf(w.number))!;
      const below = await createPartner(testDb, org, {
        recommenderId: root.accountId,
      });
      const agent = await agentFor(below.email);

      expect((await gql(agent, WAITING)).data!.importWaiting).toEqual([]);
      expect(
        errorOf(await gql(agent, INVITE_WAITING, { id: entry.id }))?.code,
      ).toBe('NOT_FOUND');
      expect(
        errorOf(await gql(agent, DISCARD_WAITING, { id: entry.id }))?.code,
      ).toBe('NOT_FOUND');

      const tree = await gql(
        agent,
        `query { structure { account { id partnerNumber awaitingSetup } } }`,
      );
      expect(tree.errors).toBeUndefined();
      const numbers = tree.data!.structure.map(
        (e: { account: { partnerNumber: string } }) => e.account.partnerNumber,
      );
      expect(numbers).not.toContain(a.number);
      expect(
        tree.data!.structure.filter(
          (e: { account: { awaitingSetup: boolean } }) =>
            e.account.awaitingSetup,
        ),
      ).toEqual([]);
    });

    it('shows the waiting room only to the upline of the import', async () => {
      const { w } = await importWithWaiting();
      const entry = (await waitingOf(w.number))!;
      const { root: other } = await createOrgWithRoot(testDb);
      const stranger = await agentFor(other.email);

      expect((await gql(stranger, WAITING)).data!.importWaiting).toEqual([]);
      const invite = await gql(stranger, INVITE_WAITING, { id: entry.id });
      expect(errorOf(invite)?.code).toBe('NOT_FOUND');
      const discard = await gql(stranger, DISCARD_WAITING, { id: entry.id });
      expect(errorOf(discard)?.code).toBe('NOT_FOUND');
      const setEmail = await gql(stranger, SET_WAITING_EMAIL, {
        id: entry.id,
        email: uniqueEmail(),
      });
      expect(errorOf(setEmail)?.code).toBe('NOT_FOUND');
    });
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

  describe('correcting the e-mail before a password is set (decision 108)', () => {
    async function importedWithLink() {
      const { root } = await createOrgWithRoot(testDb, {
        partnerCountry: 'PL',
      });
      const { csv, me, sylwia } = sampleFile();
      const platinum = await agentFor(root.email);
      await gql(platinum, RUN, { csv, anchorId: root.accountId });
      const id = (await accountOf(me.number))!.id;
      await gql(platinum, SEND, { ids: [id] });
      await dispatchUntil(app, () => Boolean(linkFrom(me.email)));
      return { root, platinum, id, me, sylwia, token: linkFrom(me.email)! };
    }

    it('changes the address, kills the link sent to the old one and logs both addresses', async () => {
      const { root, platinum, id, me, token } = await importedWithLink();
      const email = uniqueEmail();

      const body = await gql(platinum, CHANGE_EMAIL, { id, email });

      expect(body.errors).toBeUndefined();
      expect(body.data!.changeAccountEmail).toMatchObject({
        awaitingSetup: true,
        setupLinkSentAt: null,
      });
      expect((await accountOf2(id)).email).toBe(email);
      const anon = request(app.getHttpServer());
      expect(
        (await gql(anon, SETUP_PREVIEW, { token })).data!.accountSetup,
      ).toBeNull();
      const used = await gql(anon, SETUP, {
        input: {
          token,
          password: NEW_PASSWORD,
          passwordConfirmation: NEW_PASSWORD,
        },
      });
      expect(errorOf(used)?.code).toBe('SETUP_LINK_INVALID');
      const [entry] = await testDb.db
        .select()
        .from(auditLog)
        .where(
          and(
            eq(auditLog.action, 'account.email.change'),
            eq(auditLog.objectId, id),
          ),
        );
      expect(entry).toMatchObject({
        actorAccountId: root.accountId,
        before: { email: me.email },
        after: { email },
      });
    });

    it('refuses an invalid or used address and leaves the sent link working', async () => {
      const { platinum, id, sylwia, token } = await importedWithLink();

      const invalid = await gql(platinum, CHANGE_EMAIL, {
        id,
        email: 'not an e-mail',
      });
      expect(errorOf(invalid)).toMatchObject({
        code: 'VALIDATION_FAILED',
        field: 'email',
      });
      const taken = await gql(platinum, CHANGE_EMAIL, {
        id,
        email: sylwia.email,
      });
      expect(errorOf(taken)?.code).toBe('EMAIL_TAKEN');
      expect(
        (await gql(request(app.getHttpServer()), SETUP_PREVIEW, { token }))
          .data!.accountSetup,
      ).not.toBeNull();
    });

    it('refuses once the holder has set a password', async () => {
      const { platinum, id, token } = await importedWithLink();
      const done = await gql(request(app.getHttpServer()), SETUP, {
        input: {
          token,
          password: NEW_PASSWORD,
          passwordConfirmation: NEW_PASSWORD,
        },
      });
      expect(done.errors).toBeUndefined();

      const body = await gql(platinum, CHANGE_EMAIL, {
        id,
        email: uniqueEmail(),
      });
      expect(errorOf(body)).toMatchObject({
        code: 'FORBIDDEN',
        reason: 'invalid_state',
      });
    });

    it('refuses an ordinary upline, who may send the link but not choose where it goes', async () => {
      const { org, root } = await createOrgWithRoot(testDb);
      const upline = await createPartner(testDb, org, {
        recommenderId: root.accountId,
      });
      const person = { number: number(), email: uniqueEmail() };
      const agent = await agentFor(upline.email);
      await gql(agent, RUN, {
        csv: exportOf([[person.number, number(), 'Polska', person.email]]),
        anchorId: upline.accountId,
      });
      const id = (await accountOf(person.number))!.id;

      const account = await gql(agent, ACCOUNT, { id });
      expect(account.data!.account.allowedActions).toContain(
        'SEND_ACCOUNT_SETUP',
      );
      expect(account.data!.account.allowedActions).not.toContain(
        'CHANGE_ACCOUNT_EMAIL',
      );
      const body = await gql(agent, CHANGE_EMAIL, { id, email: uniqueEmail() });
      expect(errorOf(body)).toMatchObject({
        code: 'FORBIDDEN',
        reason: 'insufficient_role',
      });
      expect((await accountOf2(id)).email).toBe(person.email);
    });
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
