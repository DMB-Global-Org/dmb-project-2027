import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { SocialLinks } from '../../common/social-links.js';
import { accounts } from './accounts.js';
import { appSchema } from './app.schema.js';

// Contacts and customers (decisions 134-150). One record per person, shared by
// all organizations (rule 7); who sees it is decided by care, not by structure.

export const CONTACT_STAGES = ['CONTACT', 'CUSTOMER', 'PARTNER'] as const;
export type ContactStage = (typeof CONTACT_STAGES)[number];

export const CONSENT_TEXT_KINDS = [
  'REGULATIONS',
  'DATA_NOTICE',
  'MARKETING_EMAIL',
  'MARKETING_PARTNER',
  'PARTNER_RULES',
] as const;
export type ConsentTextKind = (typeof CONSENT_TEXT_KINDS)[number];

export const CONSENT_CHANNELS = [
  'FORM_QR',
  'FORM_GUEST',
  'SELF_SERVICE',
] as const;
export type ConsentChannel = (typeof CONSENT_CHANNELS)[number];

const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const at = (name: string) => timestamp(name, { withTimezone: true });

export const contacts = appSchema.table(
  'contacts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // Null only after anonymization.
    firstName: text('first_name'),
    // A quick entry has no last name, and an e-mail or a phone (decision 137).
    lastName: text('last_name'),
    email: text('email'),
    phone: text('phone'),
    socialLinks: jsonb('social_links')
      .$type<SocialLinks>()
      .notNull()
      .default({}),
    locale: text('locale').notNull().default('pl'),
    stage: text('stage').$type<ContactStage>().notNull().default('CONTACT'),
    // The Partner who works with the person; only they see the data (142).
    caretakerAccountId: uuid('caretaker_account_id').references(
      () => accounts.id,
    ),
    createdByAccountId: uuid('created_by_account_id').references(
      () => accounts.id,
    ),
    // The account of a contact who became a Partner.
    accountId: uuid('account_id').references(() => accounts.id),
    amwayCustomerNumber: text('amway_customer_number'),
    amwayCustomerCountry: text('amway_customer_country'),
    ageConfirmedAt: at('age_confirmed_at'),
    // The click in the thank-you e-mail (decision 136).
    confirmedAt: at('confirmed_at'),
    // Set when the record passed to this caretaker from a removed account,
    // until they open it (decision 141).
    inheritedAt: at('inherited_at'),
    anonymizedAt: at('anonymized_at'),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique('contacts_email_key').on(t.email),
    index('contacts_caretaker_idx').on(t.caretakerAccountId),
    index('contacts_phone_idx').on(t.phone),
    unique('contacts_account_key').on(t.accountId),
    check('contacts_email_lowercase', sql`${t.email} = lower(${t.email})`),
    check(
      'contacts_stage',
      sql`${t.stage} in ('CONTACT', 'CUSTOMER', 'PARTNER')`,
    ),
    check(
      'contacts_reachable',
      sql`${t.anonymizedAt} is not null or (${t.firstName} is not null and (${t.email} is not null or ${t.phone} is not null))`,
    ),
    check(
      'contacts_amway_number_pair',
      sql`(${t.amwayCustomerNumber} is null) = (${t.amwayCustomerCountry} is null)`,
    ),
  ],
);

/** Catalog of interest areas; items are switched off, never deleted (148). */
export const interests = appSchema.table(
  'interests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    position: integer('position').notNull(),
    deactivatedAt: at('deactivated_at'),
    createdAt: createdAt(),
  },
  (t) => [unique('interests_name_key').on(t.name)],
);

export const contactInterests = appSchema.table(
  'contact_interests',
  {
    contactId: uuid('contact_id')
      .notNull()
      .references(() => contacts.id, { onDelete: 'cascade' }),
    interestId: uuid('interest_id')
      .notNull()
      .references(() => interests.id),
  },
  (t) => [primaryKey({ columns: [t.contactId, t.interestId] })],
);

/** Versions of regulations and consent texts; a version never changes (138). */
export const consentTexts = appSchema.table(
  'consent_texts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind').$type<ConsentTextKind>().notNull(),
    version: integer('version').notNull(),
    // Text per locale: { pl, de, en }.
    content: jsonb('content').$type<Record<string, string>>().notNull(),
    createdByAccountId: uuid('created_by_account_id').references(
      () => accounts.id,
    ),
    createdAt: createdAt(),
  },
  (t) => [
    unique('consent_texts_kind_version_key').on(t.kind, t.version),
    check(
      'consent_texts_kind',
      sql`${t.kind} in ('REGULATIONS', 'DATA_NOTICE', 'MARKETING_EMAIL', 'MARKETING_PARTNER', 'PARTNER_RULES')`,
    ),
  ],
);

export const consents = appSchema.table(
  'consents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contactId: uuid('contact_id')
      .notNull()
      .references(() => contacts.id, { onDelete: 'cascade' }),
    textId: uuid('text_id')
      .notNull()
      .references(() => consentTexts.id),
    channel: text('channel').$type<ConsentChannel>().notNull(),
    givenAt: timestamp('given_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    withdrawnAt: at('withdrawn_at'),
  },
  (t) => [
    index('consents_contact_idx').on(t.contactId),
    check(
      'consents_channel',
      sql`${t.channel} in ('FORM_QR', 'FORM_GUEST', 'SELF_SERVICE')`,
    ),
  ],
);

/** A Partner accepted the rules before their first contact (decision 148). */
export const partnerRuleAcceptances = appSchema.table(
  'partner_rule_acceptances',
  {
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    textId: uuid('text_id')
      .notNull()
      .references(() => consentTexts.id),
    acceptedAt: timestamp('accepted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.textId] })],
);

/**
 * The permanent, revocable code behind a Partner's QR form (decision 136). It
 * is public by nature (printed), so it is stored as it is, to be shown again.
 */
export const contactFormLinks = appSchema.table(
  'contact_form_links',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    createdAt: createdAt(),
    revokedAt: at('revoked_at'),
  },
  (t) => [
    unique('contact_form_links_code_key').on(t.code),
    uniqueIndex('contact_form_links_active_key')
      .on(t.accountId)
      .where(sql`${t.revokedAt} is null`),
  ],
);

/**
 * The key that seals a person's data in the system log (decision 150). The
 * log cannot be changed, so anonymization deletes this row instead.
 */
export const contactKeys = appSchema.table('contact_keys', {
  contactId: uuid('contact_id')
    .primaryKey()
    .references(() => contacts.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  createdAt: createdAt(),
});

/** Settings the SuperAdministrator edits, e.g. the data controller (145). */
export const appSettings = appSchema.table('app_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedByAccountId: uuid('updated_by_account_id').references(
    () => accounts.id,
  ),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export type ContactRow = typeof contacts.$inferSelect;

/**
 * A person who registered under another sponsor leaves their care Partner's
 * list; this note stays, without saying where they went (decision 151).
 */
export const contactDepartures = appSchema.table(
  'contact_departures',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    contactId: uuid('contact_id')
      .notNull()
      .references(() => contacts.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    dismissedAt: at('dismissed_at'),
  },
  (t) => [index('contact_departures_account_idx').on(t.accountId)],
);

export const FORM_NOTICE_KINDS = [
  'ALREADY_KNOWN',
  'ALREADY_PARTNER',
  // Somebody deleted their own data; the note names nobody (decision 154).
  'SELF_DELETED',
  // The person confirmed that the caller looks after them now.
  'CHANGED_TO_YOU',
  // Handed over by the previous Partner or by the Platinum.
  'HANDED_TO_YOU',
] as const;
export type FormNoticeKind = (typeof FORM_NOTICE_KINDS)[number];

/**
 * Tells a Partner that somebody who filled in their form is in dMb already
 * (decision 140). Deleted once read: it holds a name.
 */
export const contactFormNotices = appSchema.table(
  'contact_form_notices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    contactId: uuid('contact_id').references(() => contacts.id, {
      onDelete: 'cascade',
    }),
    kind: text('kind').$type<FormNoticeKind>().notNull(),
    name: text('name').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('contact_form_notices_account_idx').on(t.accountId),
    check(
      'contact_form_notices_kind',
      sql`${t.kind} in ('ALREADY_KNOWN', 'ALREADY_PARTNER', 'SELF_DELETED', 'CHANGED_TO_YOU', 'HANDED_TO_YOU')`,
    ),
  ],
);

export const MESSAGE_KINDS = [
  'CONFIRMATION',
  'INFO',
  'ACCESS',
  // The person chose another Partner and has to confirm it (decision 162).
  'CARETAKER_CHANGE',
  // Told when the care Partner changed, if the settings say so (decision 149).
  'CARETAKER_CHANGED',
] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

/** The messages to accounts; one kind per wording (decision 146). */
export const SYSTEM_MESSAGE_KINDS = [
  'INVITATION_PARTNER',
  'INVITATION_PLATINUM',
  'ACCOUNT_SETUP',
  'PASSWORD_RESET',
  'PASSWORD_CHANGED',
  'EMAIL_VERIFICATION',
  'SECOND_FACTOR_CODE',
  'SECOND_FACTOR_ENABLED',
  'SECOND_FACTOR_DISABLED',
  'SECOND_FACTOR_RESET',
  'SECOND_FACTOR_TOTP_ADDED',
  'SECOND_FACTOR_TOTP_REMOVED',
  'SECOND_FACTOR_PASSKEY_ADDED',
  'SECOND_FACTOR_PASSKEY_REMOVED',
  'SECOND_FACTOR_EMAIL_CODE_OFF',
  'SECOND_FACTOR_EMAIL_CODE_ON',
  'PROFILE_COMPLETED',
  'PROMOTED',
  'RECOMMENDER_MOVED',
  'RECOMMENDER_NEW',
  'RECOMMENDER_PREVIOUS',
  'CARETAKER_NEW',
  'CARETAKER_PREVIOUS',
] as const;
export type SystemMessageKind = (typeof SYSTEM_MESSAGE_KINDS)[number];
export type AnyMessageKind = MessageKind | SystemMessageKind;

export interface MessageContent {
  subject: string;
  body: string;
}

/**
 * E-mails to contacts as the SuperAdministrator worded them (decision 146).
 * Until there is a row, the wording in the code is used.
 */
export const messageTexts = appSchema.table(
  'message_texts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind').$type<AnyMessageKind>().notNull(),
    version: integer('version').notNull(),
    content: jsonb('content').$type<Record<string, MessageContent>>().notNull(),
    createdByAccountId: uuid('created_by_account_id').references(
      () => accounts.id,
    ),
    createdAt: createdAt(),
  },
  (t) => [
    unique('message_texts_kind_version_key').on(t.kind, t.version),
    check(
      'message_texts_kind',
      sql.raw(
        `"kind" in ('CONFIRMATION', 'INFO', 'ACCESS', 'CARETAKER_CHANGE', 'CARETAKER_CHANGED', 'INVITATION_PARTNER', 'INVITATION_PLATINUM', 'ACCOUNT_SETUP', 'PASSWORD_RESET', 'PASSWORD_CHANGED', 'EMAIL_VERIFICATION', 'SECOND_FACTOR_CODE', 'SECOND_FACTOR_ENABLED', 'SECOND_FACTOR_DISABLED', 'SECOND_FACTOR_RESET', 'SECOND_FACTOR_TOTP_ADDED', 'SECOND_FACTOR_TOTP_REMOVED', 'SECOND_FACTOR_PASSKEY_ADDED', 'SECOND_FACTOR_PASSKEY_REMOVED', 'SECOND_FACTOR_EMAIL_CODE_OFF', 'SECOND_FACTOR_EMAIL_CODE_ON', 'PROFILE_COMPLETED', 'PROMOTED', 'RECOMMENDER_MOVED', 'RECOMMENDER_NEW', 'RECOMMENDER_PREVIOUS', 'CARETAKER_NEW', 'CARETAKER_PREVIOUS')`,
      ),
    ),
  ],
);

/**
 * CONFIRM only confirms an address; ACCESS opens one's own data for a short
 * while; EMAIL does the same and moves the record to the new address;
 * CARETAKER offers the change to the Partner whose form was filled in.
 */
export type EmailTokenPurpose = 'CONFIRM' | 'ACCESS' | 'EMAIL' | 'CARETAKER';

/** What the new Partner's form said, applied once the person confirms. */
export interface CaretakerChange {
  caretakerAccountId: string;
  textIds: string[];
  channel: 'FORM_QR' | 'FORM_GUEST';
}

/** The links of e-mails to contacts; only their hashes are kept. */
export const contactEmailTokens = appSchema.table(
  'contact_email_tokens',
  {
    tokenHash: text('token_hash').primaryKey(),
    contactId: uuid('contact_id')
      .notNull()
      .references(() => contacts.id, { onDelete: 'cascade' }),
    // A link confirms the address it was sent to, not a later one.
    email: text('email').notNull(),
    purpose: text('purpose')
      .$type<EmailTokenPurpose>()
      .notNull()
      .default('CONFIRM'),
    // For CARETAKER links only.
    change: jsonb('change').$type<CaretakerChange>(),
    createdAt: createdAt(),
  },
  (t) => [index('contact_email_tokens_contact_idx').on(t.contactId)],
);

export const CONTACT_EVENT_KINDS = ['BOM', 'POM', 'QMRA'] as const;
export type ContactEventKind = (typeof CONTACT_EVENT_KINDS)[number];

/**
 * A meeting or test that took place (decisions 143 and 160). It belongs to the
 * person and goes with them to the next care Partner; no notes and nothing
 * about health (rule 8).
 */
export const contactEvents = appSchema.table(
  'contact_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contactId: uuid('contact_id')
      .notNull()
      .references(() => contacts.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<ContactEventKind>().notNull(),
    happenedOn: date('happened_on', { mode: 'string' }).notNull(),
    // The Partner who recorded it.
    partnerAccountId: uuid('partner_account_id')
      .notNull()
      .references(() => accounts.id),
    // QMRA only: "zgoda na test - jest" (decision 144).
    testConsent: boolean('test_consent').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index('contact_events_contact_idx').on(t.contactId),
    check('contact_events_kind', sql`${t.kind} in ('BOM', 'POM', 'QMRA')`),
    check(
      'contact_events_test_consent',
      sql`${t.kind} = 'QMRA' or not ${t.testConsent}`,
    ),
  ],
);
