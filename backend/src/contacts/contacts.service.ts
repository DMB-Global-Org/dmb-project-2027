import { Inject, Injectable } from '@nestjs/common';
import { or, and, asc, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext, RequestMeta } from '../auth/auth.types.js';
import { can } from '../authz/can.js';
import type { Decision } from '../authz/types.js';
import { appError } from '../common/graphql-error.js';
import { InvitationsService } from '../invitations/invitations.service.js';
import { OrgSchemaService } from '../org/org-schema.service.js';
import { resolveLocale } from '../mail/templates/index.js';
import { DB, type Database } from '../db/database.tokens.js';
import {
  contactEvents,
  accounts,
  consents,
  consentTexts,
  contactDepartures,
  contactFormNotices,
  contactInterests,
  contacts,
  interests,
  partnerRuleAcceptances,
  type ContactRow,
} from '../db/schema/index.js';
import { TxRunner, type Tx } from '../db/tx-runner.js';
import { anonymizeContact, removeContact } from './anonymize.js';
import { deletionInDays } from './retention-rules.js';
import { ContactMailService } from './contact-mail.service.js';
import { ContactSettingsService } from './contact-settings.service.js';
import type { ConsentTextModel } from './contact-settings.models.js';
import type {
  Contact,
  ContactCard,
  ContactsOverview,
} from './contacts.models.js';
import type { ContactData, ContactEventData } from './contacts.schemas.js';
import { infoMessage } from './info-message.js';
import { partnerNames } from './partner-name.js';

function assertAllowed(decision: Decision): void {
  if (decision.allowed) return;
  // Somebody else's contact looks like no contact at all.
  if (
    decision.reason === 'not_caretaker' ||
    decision.reason === 'contact_anonymized'
  ) {
    throw appError('NOT_FOUND');
  }
  throw appError('FORBIDDEN', { reason: decision.reason });
}

const factsOf = (auth: AuthContext, row: ContactRow) => ({
  isCaretaker: row.caretakerAccountId === auth.accountId,
  // A Partner's record is theirs as much as a confirmed one.
  confirmed: row.confirmedAt !== null || row.accountId !== null,
  anonymized: row.anonymizedAt !== null,
});

/** What the log keeps about a record (sealed with the person's key). */
const snapshot = (row: ContactRow, interestIds: string[]) => ({
  firstName: row.firstName,
  lastName: row.lastName,
  email: row.email,
  phone: row.phone,
  socialLinks: row.socialLinks,
  locale: row.locale,
  stage: row.stage,
  amwayCustomerNumber: row.amwayCustomerNumber,
  amwayCustomerCountry: row.amwayCustomerCountry,
  interestIds,
});

const eventSnapshot = (event: ContactEventData) => ({
  kind: event.kind,
  happenedOn: event.happenedOn,
  testConsent: event.testConsent,
});

const toContact = (
  row: ContactRow,
  interestIds: string[],
  caretakerName: string | null = null,
): Contact => ({
  id: row.id,
  firstName: row.firstName ?? '',
  lastName: row.lastName,
  email: row.email,
  phone: row.phone,
  socialLinks: row.socialLinks,
  locale: row.locale,
  stage: row.stage,
  amwayCustomerNumber: row.amwayCustomerNumber,
  amwayCustomerCountry: row.amwayCustomerCountry,
  confirmed: row.confirmedAt !== null,
  deletionInDays: deletionInDays(row),
  inherited: row.inheritedAt !== null,
  createdAt: row.createdAt,
  interestIds,
  caretakerName,
});

@Injectable()
export class ContactsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tx: TxRunner,
    private readonly audit: AuditService,
    private readonly settings: ContactSettingsService,
    private readonly mail: ContactMailService,
    private readonly invitations: InvitationsService,
    private readonly orgs: OrgSchemaService,
  ) {}

  /** The caller's contacts; the SuperAdministrator gets everybody's. */
  async overview(
    auth: AuthContext,
    countries: string[],
  ): Promise<ContactsOverview> {
    const rules = await this.currentRules();
    const accepted = rules ? await this.accepted(auth, rules.id) : false;
    const ready = (await this.settings.controller(this.db)) !== null;
    const all = auth.actor.isSuperAdmin;
    const rows = await this.db
      .select()
      .from(contacts)
      .where(
        and(
          isNull(contacts.anonymizedAt),
          all ? undefined : eq(contacts.caretakerAccountId, auth.accountId),
        ),
      )
      .orderBy(desc(contacts.createdAt));
    const chosen = await this.interestsOf(rows.map((r) => r.id));
    const names = all
      ? await partnerNames(
          this.db,
          rows.map((r) => r.caretakerAccountId),
        )
      : new Map<string, string>();
    const catalog = await this.db
      .select()
      .from(interests)
      .orderBy(asc(interests.position), asc(interests.name));

    return {
      contacts: rows.map((row) =>
        toContact(
          row,
          chosen.get(row.id) ?? [],
          names.get(row.caretakerAccountId ?? '') ?? null,
        ),
      ),
      interests: catalog.map((i) => ({
        id: i.id,
        name: i.name,
        active: i.deactivatedAt === null,
      })),
      countries,
      departures: await this.departures(auth),
      former: await this.former(auth),
      formNotices: await this.db
        .select({
          id: contactFormNotices.id,
          kind: contactFormNotices.kind,
          name: contactFormNotices.name,
          createdAt: contactFormNotices.createdAt,
        })
        .from(contactFormNotices)
        .where(eq(contactFormNotices.accountId, auth.accountId))
        .orderBy(desc(contactFormNotices.createdAt)),
      canCreate: can(auth.actor, {
        action: 'CONTACT_CREATE',
        rulesAccepted: true,
      }).allowed,
      ready,
      rulesToAccept: accepted ? null : rules,
      rulesPublished: rules !== null,
    };
  }

  /** The current rules only: a new version is accepted anew. */
  async acceptRules(
    auth: AuthContext,
    textId: string,
    meta: RequestMeta,
  ): Promise<void> {
    assertAllowed(
      can(auth.actor, { action: 'CONTACT_CREATE', rulesAccepted: true }),
    );
    const rules = await this.currentRules();
    if (rules?.id !== textId) throw appError('NOT_FOUND');
    await this.tx.run(async (tx) => {
      const [added] = await tx
        .insert(partnerRuleAcceptances)
        .values({ accountId: auth.accountId, textId })
        .onConflictDoNothing()
        .returning({ textId: partnerRuleAcceptances.textId });
      if (!added) return;
      await this.audit.record(tx, {
        actorAccountId: auth.accountId,
        action: 'contact.rules.accept',
        objectType: 'consent_text',
        objectId: textId,
        subjectAccountId: auth.accountId,
        after: { version: rules.version },
        meta,
      });
    });
  }

  async create(
    auth: AuthContext,
    input: ContactData,
    meta: RequestMeta,
  ): Promise<Contact> {
    const rules = await this.currentRules();
    assertAllowed(
      can(auth.actor, {
        action: 'CONTACT_CREATE',
        rulesAccepted: rules ? await this.accepted(auth, rules.id) : false,
      }),
    );
    if (!(await this.settings.controller(this.db))) {
      throw appError('CONTACTS_NOT_READY');
    }

    return this.tx.run(async (tx) => {
      await this.assertUnique(tx, auth, input, null);
      const chosen = await this.assignable(tx, input.interestIds, []);
      const [row] = await tx
        .insert(contacts)
        .values({
          ...this.columns(input),
          caretakerAccountId: auth.accountId,
          createdByAccountId: auth.accountId,
        })
        .returning();
      await this.setInterests(tx, row!.id, chosen);
      await this.log(tx, auth, 'contact.create', row!.id, meta, {
        after: snapshot(row!, chosen),
      });
      await this.tellPerson(tx, row!, auth.accountId);
      return toContact(row!, chosen);
    });
  }

  /**
   * One person's card. The SuperAdministrator's look at somebody else's
   * contact is logged (decision 142).
   */
  async card(
    auth: AuthContext,
    id: string,
    meta: RequestMeta,
  ): Promise<ContactCard> {
    return this.tx.run(async (tx) => {
      const row = await this.find(tx, id);
      const facts = factsOf(auth, row);
      assertAllowed(
        can(auth.actor, { action: 'CONTACT_VIEW', contact: facts }),
      );
      if (!facts.isCaretaker) {
        await this.log(tx, auth, 'contact.view', id, meta, {});
      } else if (row.inheritedAt) {
        await tx
          .update(contacts)
          .set({ inheritedAt: null })
          .where(eq(contacts.id, id));
      }
      const chosen = (await this.interestsOf([id], tx)).get(id) ?? [];
      const names = facts.isCaretaker
        ? new Map<string, string>()
        : await partnerNames(tx, [row.caretakerAccountId]);

      const given = await tx
        .select({
          kind: consentTexts.kind,
          version: consentTexts.version,
          givenAt: consents.givenAt,
          withdrawnAt: consents.withdrawnAt,
        })
        .from(consents)
        .innerJoin(consentTexts, eq(consentTexts.id, consents.textId))
        .where(eq(consents.contactId, id))
        .orderBy(asc(consentTexts.kind));

      const happened = await tx
        .select()
        .from(contactEvents)
        .where(eq(contactEvents.contactId, id))
        .orderBy(desc(contactEvents.happenedOn), desc(contactEvents.createdAt));
      const authors = auth.actor.isSuperAdmin
        ? await partnerNames(
            tx,
            happened.map((e) => e.partnerAccountId),
          )
        : new Map<string, string>();

      return {
        events: happened.map((e) => ({
          id: e.id,
          kind: e.kind,
          happenedOn: e.happenedOn,
          testConsent: e.testConsent,
          partnerName: authors.get(e.partnerAccountId) ?? null,
          canChange: can(auth.actor, {
            action: 'CONTACT_EVENT_CHANGE',
            contact: facts,
            isAuthor: e.partnerAccountId === auth.accountId,
          }).allowed,
        })),
        canAddEvent: can(auth.actor, {
          action: 'CONTACT_EVENT_ADD',
          contact: facts,
        }).allowed,
        consents: given.map((c) => ({
          kind: c.kind,
          version: c.version,
          givenAt: c.givenAt,
          withdrawn: c.withdrawnAt !== null,
        })),
        contact: toContact(
          row,
          chosen,
          names.get(row.caretakerAccountId ?? '') ?? null,
        ),
        // Who filled in a form has read it all there already.
        infoMessage:
          facts.isCaretaker && given.length === 0
            ? await this.message(tx, auth, row)
            : null,
        canDelete: can(auth.actor, {
          action: 'CONTACT_DELETE',
          contact: facts,
        }).allowed,
        canInvite: facts.isCaretaker && row.accountId === null,
        canHandOver: can(auth.actor, {
          action: 'CONTACT_HAND_OVER',
          contact: facts,
          isPartner: row.accountId !== null,
        }).allowed,
        partnerCountries: auth.orgSchema
          ? await this.orgs.countryGroup(auth.orgSchema, tx)
          : [],
      };
    });
  }

  async addEvent(
    auth: AuthContext,
    contactId: string,
    input: ContactEventData,
    meta: RequestMeta,
  ): Promise<void> {
    await this.tx.run(async (tx) => {
      const row = await this.find(tx, contactId);
      assertAllowed(
        can(auth.actor, {
          action: 'CONTACT_EVENT_ADD',
          contact: factsOf(auth, row),
        }),
      );
      await tx
        .insert(contactEvents)
        .values({ ...input, contactId, partnerAccountId: auth.accountId });
      await this.log(tx, auth, 'contact.event.add', contactId, meta, {
        after: input,
      });
    });
  }

  async updateEvent(
    auth: AuthContext,
    eventId: string,
    input: ContactEventData,
    meta: RequestMeta,
  ): Promise<void> {
    await this.tx.run(async (tx) => {
      const event = await this.changeableEvent(tx, auth, eventId);
      await tx
        .update(contactEvents)
        .set(input)
        .where(eq(contactEvents.id, eventId));
      await this.log(tx, auth, 'contact.event.update', event.contactId, meta, {
        before: eventSnapshot(event),
        after: input,
      });
    });
  }

  async deleteEvent(
    auth: AuthContext,
    eventId: string,
    meta: RequestMeta,
  ): Promise<void> {
    await this.tx.run(async (tx) => {
      const event = await this.changeableEvent(tx, auth, eventId);
      await tx.delete(contactEvents).where(eq(contactEvents.id, eventId));
      await this.log(tx, auth, 'contact.event.delete', event.contactId, meta, {
        before: eventSnapshot(event),
      });
    });
  }

  /** An event the caller may change, with its contact locked. */
  private async changeableEvent(tx: Tx, auth: AuthContext, eventId: string) {
    const [found] = await tx
      .select({ contactId: contactEvents.contactId })
      .from(contactEvents)
      .where(eq(contactEvents.id, eventId));
    if (!found) throw appError('NOT_FOUND');
    const facts = factsOf(auth, await this.find(tx, found.contactId));
    const [event] = await tx
      .select()
      .from(contactEvents)
      .where(eq(contactEvents.id, eventId));
    if (!event) throw appError('NOT_FOUND');
    assertAllowed(
      can(auth.actor, {
        action: 'CONTACT_EVENT_CHANGE',
        contact: facts,
        isAuthor: event.partnerAccountId === auth.accountId,
      }),
    );
    return event;
  }

  /**
   * The person registered with Amway under the caller (decision 151): a
   * registration link with the number filled in. The record becomes a Partner
   * when they register; the password and consents are theirs to give.
   */
  async invite(
    auth: AuthContext,
    id: string,
    partner: { partnerNumber: string; partnerCountry: string },
    meta: RequestMeta,
  ): Promise<string> {
    const [row] = await this.db
      .select()
      .from(contacts)
      .where(eq(contacts.id, id));
    if (!row) throw appError('NOT_FOUND');
    const facts = factsOf(auth, row);
    assertAllowed(
      can(auth.actor, { action: 'CONTACT_UPDATE', contact: facts }),
    );
    // Only the sponsor themselves: their name goes into the structure.
    if (!facts.isCaretaker || !auth.orgSchema) throw appError('NOT_FOUND');
    if (row.accountId) throw appError('CONTACT_IS_PARTNER');
    const countries = await this.orgs.countryGroup(auth.orgSchema);
    if (!countries.includes(partner.partnerCountry)) {
      throw appError('PARTNER_COUNTRY_NOT_ALLOWED', { field: 'country' });
    }
    const [taken] = await this.db
      .select({ id: accounts.id })
      .from(accounts)
      .where(
        and(
          eq(accounts.partnerCountry, partner.partnerCountry),
          eq(accounts.partnerNumber, partner.partnerNumber),
        ),
      );
    if (taken) {
      throw appError('PARTNER_NUMBER_TAKEN', { field: 'partnerNumber' });
    }

    const { url } = await this.invitations.create(
      auth,
      {
        kind: 'PARTNER',
        recipientEmail: row.email ?? undefined,
        recipientPhone: row.phone ?? undefined,
        locale: resolveLocale(row.locale),
        // Shared by hand, like any link.
        sendEmail: false,
        contact: { id, ...partner },
      },
      meta,
    );
    return url;
  }

  async dismissFormNotice(auth: AuthContext, id: string): Promise<void> {
    await this.db
      .delete(contactFormNotices)
      .where(
        and(
          eq(contactFormNotices.id, id),
          eq(contactFormNotices.accountId, auth.accountId),
        ),
      );
  }

  async dismissDeparture(auth: AuthContext, id: string): Promise<void> {
    await this.db
      .update(contactDepartures)
      .set({ dismissedAt: new Date() })
      .where(
        and(
          eq(contactDepartures.id, id),
          eq(contactDepartures.accountId, auth.accountId),
        ),
      );
  }

  /** Names only; an anonymized person leaves no note. */
  /**
   * Everybody who left, by name, with the events the caller recorded; a note
   * once dismissed stays here.
   */
  private async former(auth: AuthContext) {
    const rows = await this.db
      .selectDistinct({
        id: contacts.id,
        firstName: contacts.firstName,
        lastName: contacts.lastName,
      })
      .from(contactDepartures)
      .innerJoin(contacts, eq(contacts.id, contactDepartures.contactId))
      .where(
        and(
          eq(contactDepartures.accountId, auth.accountId),
          isNull(contacts.anonymizedAt),
          or(
            isNull(contacts.caretakerAccountId),
            ne(contacts.caretakerAccountId, auth.accountId),
          ),
        ),
      );
    const events = await this.ownEvents(
      auth,
      rows.map((r) => r.id),
    );
    return rows
      .map((r) => ({
        id: r.id,
        name: [r.firstName, r.lastName].filter(Boolean).join(' '),
        events: events.get(r.id) ?? [],
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  private async ownEvents(auth: AuthContext, contactIds: string[]) {
    const byContact = new Map<string, { kind: string; happenedOn: string }[]>();
    if (contactIds.length === 0) return byContact;
    const rows = await this.db
      .select()
      .from(contactEvents)
      .where(
        and(
          eq(contactEvents.partnerAccountId, auth.accountId),
          inArray(contactEvents.contactId, contactIds),
        ),
      )
      .orderBy(desc(contactEvents.happenedOn));
    for (const { contactId, kind, happenedOn } of rows) {
      const list = byContact.get(contactId) ?? [];
      byContact.set(contactId, [...list, { kind, happenedOn }]);
    }
    return byContact;
  }

  private async departures(auth: AuthContext) {
    const rows = await this.db
      .select({
        id: contactDepartures.id,
        contactId: contacts.id,
        firstName: contacts.firstName,
        lastName: contacts.lastName,
        createdAt: contactDepartures.createdAt,
      })
      .from(contactDepartures)
      .innerJoin(contacts, eq(contacts.id, contactDepartures.contactId))
      .where(
        and(
          eq(contactDepartures.accountId, auth.accountId),
          isNull(contactDepartures.dismissedAt),
          isNull(contacts.anonymizedAt),
        ),
      )
      .orderBy(desc(contactDepartures.createdAt));
    const events = await this.ownEvents(
      auth,
      rows.map((r) => r.contactId),
    );
    return rows.map((r) => ({
      id: r.id,
      events: events.get(r.contactId) ?? [],
      name: [r.firstName, r.lastName].filter(Boolean).join(' '),
      createdAt: r.createdAt,
    }));
  }

  async update(
    auth: AuthContext,
    id: string,
    input: ContactData,
    meta: RequestMeta,
  ): Promise<Contact> {
    return this.tx.run(async (tx) => {
      const row = await this.find(tx, id);
      assertAllowed(
        can(auth.actor, {
          action: 'CONTACT_UPDATE',
          contact: factsOf(auth, row),
        }),
      );
      const emailChanged = input.email !== row.email;
      // The confirmed address is how the person logs in; it is theirs.
      if (emailChanged && (row.confirmedAt || row.accountId))
        throw appError('EMAIL_LOCKED');
      await this.assertUnique(tx, auth, input, row);
      const before = (await this.interestsOf([id], tx)).get(id) ?? [];
      const chosen = await this.assignable(tx, input.interestIds, before);
      const [updated] = await tx
        .update(contacts)
        .set({
          ...this.columns(input),
          ...(row.stage === 'PARTNER' ? { stage: row.stage } : {}),
        })
        .where(eq(contacts.id, id))
        .returning();
      await this.setInterests(tx, id, chosen);
      await this.log(tx, auth, 'contact.update', id, meta, {
        before: snapshot(row, before),
        after: snapshot(updated!, chosen),
      });
      if (emailChanged) {
        // The old address is gone from the record, so from the outbox too.
        if (row.email) await this.mail.forget(tx, row.email);
        await this.tellPerson(tx, updated!, auth.accountId);
      }
      return toContact(updated!, chosen);
    });
  }

  /**
   * An unconfirmed entry disappears. A confirmed record (SuperAdministrator
   * only) is anonymized: what happened stays, about nobody.
   */
  async remove(
    auth: AuthContext,
    id: string,
    meta: RequestMeta,
  ): Promise<void> {
    await this.tx.run(async (tx) => {
      const row = await this.find(tx, id);
      assertAllowed(
        can(auth.actor, {
          action: 'CONTACT_DELETE',
          contact: factsOf(auth, row),
        }),
      );
      await this.log(tx, auth, 'contact.delete', id, meta, {});
      if (row.email) await this.mail.forget(tx, row.email);
      if (!row.confirmedAt) {
        await removeContact(tx, id);
        return;
      }
      await anonymizeContact(tx, id);
    });
  }

  /**
   * A new address hears from dMb: a link to confirm when the person left
   * consents, otherwise who keeps their data and why (decision 137).
   */
  private async tellPerson(
    tx: Tx,
    row: ContactRow,
    caretakerId: string,
  ): Promise<void> {
    const { email } = row;
    if (!email || row.accountId) return;
    const [consent] = await tx
      .select({ textId: consents.textId })
      .from(consents)
      .where(eq(consents.contactId, row.id))
      .limit(1);
    await this.mail.send(
      tx,
      consent ? 'CONFIRMATION' : 'INFO',
      { ...row, email },
      caretakerId,
    );
  }

  private columns(input: ContactData) {
    return {
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: input.phone,
      ...(input.socialLinks && { socialLinks: input.socialLinks }),
      locale: input.locale,
      stage: input.stage,
      amwayCustomerNumber: input.amwayCustomerNumber,
      amwayCustomerCountry: input.amwayCustomerNumber
        ? input.amwayCustomerCountry
        : null,
    };
  }

  private log(
    tx: Tx,
    auth: AuthContext,
    action: string,
    contactId: string,
    meta: RequestMeta,
    change: { before?: unknown; after?: unknown },
  ): Promise<void> {
    return this.audit.record(tx, {
      actorAccountId: auth.accountId,
      action,
      objectType: 'contact',
      objectId: contactId,
      contactId,
      ...change,
      meta,
    });
  }

  /** The row, locked for the rest of the transaction. */
  private async find(tx: Tx, id: string): Promise<ContactRow> {
    const [row] = await tx
      .select()
      .from(contacts)
      .where(eq(contacts.id, id))
      .for('update');
    if (!row) throw appError('NOT_FOUND');
    return row;
  }

  /**
   * An e-mail is one person (decision 140). A phone may be shared, so it only
   * asks. Nothing is said about whose contact somebody else's is.
   */
  private async assertUnique(
    tx: Tx,
    auth: AuthContext,
    input: ContactData,
    current: ContactRow | null,
  ): Promise<void> {
    if (input.email && input.email !== current?.email) {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`contact:${input.email}`}))`,
      );
      const [partner] = await tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(eq(accounts.email, input.email));
      if (partner) throw appError('CONTACT_IS_PARTNER', { field: 'email' });
      const [known] = await tx
        .select({ id: contacts.id, caretaker: contacts.caretakerAccountId })
        .from(contacts)
        .where(eq(contacts.email, input.email));
      if (known) {
        throw appError('CONTACT_EXISTS', {
          field: 'email',
          ...(known.caretaker === auth.accountId ? { id: known.id } : {}),
        });
      }
    }
    if (input.phone && input.phone !== current?.phone && !input.confirmPhone) {
      const [known] = await tx
        .select({ id: contacts.id })
        .from(contacts)
        .where(
          and(
            eq(contacts.phone, input.phone),
            current ? ne(contacts.id, current.id) : undefined,
          ),
        )
        .limit(1);
      if (known) throw appError('PHONE_KNOWN', { field: 'phone' });
    }
  }

  /** Switched-off interests stay where they are but are not newly assigned. */
  private async assignable(
    tx: Tx,
    wanted: string[],
    held: string[],
  ): Promise<string[]> {
    if (wanted.length === 0) return [];
    const rows = await tx
      .select()
      .from(interests)
      .where(inArray(interests.id, wanted));
    return rows
      .filter((r) => r.deactivatedAt === null || held.includes(r.id))
      .map((r) => r.id);
  }

  private async setInterests(
    tx: Tx,
    contactId: string,
    ids: string[],
  ): Promise<void> {
    await tx
      .delete(contactInterests)
      .where(eq(contactInterests.contactId, contactId));
    if (ids.length === 0) return;
    await tx
      .insert(contactInterests)
      .values(ids.map((interestId) => ({ contactId, interestId })));
  }

  private async interestsOf(
    ids: string[],
    executor: Database | Tx = this.db,
  ): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (ids.length === 0) return map;
    const rows = await executor
      .select()
      .from(contactInterests)
      .where(inArray(contactInterests.contactId, ids));
    for (const row of rows) {
      map.set(row.contactId, [
        ...(map.get(row.contactId) ?? []),
        row.interestId,
      ]);
    }
    return map;
  }

  private async message(
    tx: Tx,
    auth: AuthContext,
    row: ContactRow,
  ): Promise<string | null> {
    const controller = await this.settings.controller(tx);
    if (!controller) return null;
    const names = await partnerNames(tx, [auth.accountId]);
    return infoMessage(resolveLocale(row.locale), {
      firstName: row.firstName ?? '',
      partnerName: names.get(auth.accountId) ?? auth.email,
      company: controller.name,
      companyEmail: controller.email,
    });
  }

  private async currentRules(): Promise<ConsentTextModel | null> {
    const texts = await this.settings.currentTexts();
    return texts.find((t) => t.kind === 'PARTNER_RULES') ?? null;
  }

  private async accepted(auth: AuthContext, textId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ textId: partnerRuleAcceptances.textId })
      .from(partnerRuleAcceptances)
      .where(
        and(
          eq(partnerRuleAcceptances.accountId, auth.accountId),
          eq(partnerRuleAcceptances.textId, textId),
        ),
      );
    return row !== undefined;
  }
}
