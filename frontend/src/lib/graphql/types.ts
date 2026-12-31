import type { SocialLinks } from "@/lib/social";
export const ROLES = [
  "GENERAL",
  "FOUNDATION",
  "BUILDER",
  "SILVER",
  "PLATINUM",
  "EMERALD",
  "DIAMOND",
] as const;
export type Role = (typeof ROLES)[number];

export const PARTNER_STATUSES = [
  // Display order: the first one is also the default of a new account.
  "ACTIVE",
  "INACTIVE",
  "LEADER_CLUB",
  "GO_MAGIC",
  "DIAMOND_SCHOOL",
] as const;
export type PartnerStatus = (typeof PARTNER_STATUSES)[number];

/** Platinum and the levels above it (Emerald, Diamond): heads of organizations. */
export const PLATINUM_LEVELS: readonly Role[] = ["PLATINUM", "EMERALD", "DIAMOND"];
export function isPlatinumLevel(role: Role | null): boolean {
  return role !== null && PLATINUM_LEVELS.includes(role);
}

/** Who may send organizational mailings (the permission engine decides on the server). */
export function canSendMailing(viewer: Viewer): boolean {
  return isPlatinumLevel(viewer.role) || viewer.isAdministrator || viewer.isSuperAdmin;
}

export interface Mailing {
  id: string;
  subject: string;
  minRole: Role;
  recipientCount: number;
  createdAt: string;
  pending: number;
  sent: number;
  failed: number;
}

export type AccountState = "PENDING_ACTIVATION" | "ACTIVE" | "DEACTIVATED";

export interface Viewer {
  id: string;
  email: string;
  /** Amway qualification; null for the SuperAdministrator (decision 122). */
  role: Role | null;
  isAdministrator: boolean;
  isSuperAdmin: boolean;
  state: AccountState;
  locale: string;
  /** Two-factor authentication is on (decision 124). */
  mfaEnabled: boolean;
}

/** A pending second step; `token` goes back with the code. */
export interface SecondFactorChallenge {
  token: string;
  /** False when too many codes were sent this hour. */
  codeSent: boolean;
  /** The step can be passed with a passkey. */
  passkey: boolean;
  /** The step can be passed with a code of the authenticator app. */
  totp: boolean;
  totpName: string | null;
  /** False when the holder turned the e-mailed code off. */
  emailAllowed: boolean;
  resendAt: string;
}

export interface SecondFactorSettings {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesLeft: number;
  trustedDevices: number;
  trustedDeviceList: TrustedDevice[];
  thisDeviceTrusted: boolean;
  emailCodeEnabled: boolean;
  passkeys: Passkey[];
  passkeyRpId: string;
  /** False when the server offers no authenticator apps. */
  totpAvailable: boolean;
  totpApp: TotpApp | null;
}

export interface TrustedDevice {
  id: string;
  browser: string | null;
  system: string | null;
  addedAt: string;
  expiresAt: string;
  /** The browser that is asking. */
  current: boolean;
}

export interface TotpApp {
  name: string | null;
  addedAt: string;
  lastUsedAt: string | null;
}

export interface TotpSetup {
  secret: string;
  qrCode: string;
}

export interface Passkey {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  /** Synchronised to the holder's other devices. */
  backedUp: boolean;
  credentialId: string;
}

export interface PasskeyRequest {
  token: string;
  options: string;
}

export interface PasskeyProof {
  token: string;
  response: string;
}

/** An e-mailed or recovery code, a passkey, or a code of the app. */
export type SecondFactorAnswer = { code: string } | { passkey: PasskeyProof } | { totp: string };

export interface Account {
  id: string;
  email: string;
  /** The owner proved the address with a code (decision 116). */
  emailVerified: boolean;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  socialLinks: SocialLinks;
  partnerNumber: string | null;
  partnerCountry: string | null;
  role: Role;
  /** "Jest Administratorem" (decision 122). */
  isAdministrator: boolean;
  status: PartnerStatus;
  state: AccountState;
  profileCompleted: boolean;
  recommenderId: string | null;
  /** Only on the single-account view (decision 120). */
  recommender?: UplinePerson | null;
  platinum?: UplinePerson | null;
  isOrgRoot: boolean;
  detachedOrg: boolean;
  promotedAt: string | null;
  promotedBy: string | null;
  removed: boolean;
  allowedActions: string[];
  assignableRoles: Role[];
  /** The caller may import a structure under this account. */
  canReceiveImport: boolean;
  /** ISO codes allowed for the Partner number; filled on the account page only. */
  partnerCountries: string[];
  /** Imported, the holder has not set a password yet (decision 96). */
  awaitingSetup: boolean;
  /** The last link to set the password that can still be used. */
  setupLinkSentAt: string | null;
  setupLinkExpiresAt: string | null;
}

export interface RecommenderCandidate {
  id: string;
  partnerNumber: string | null;
  partnerCountry: string | null;
  email: string;
  firstName: string | null;
  lastName: string | null;
  depth: number;
}

export interface StructureEntry {
  depth: number;
  account: Account;
}

/** A person above an account (sponsor, direct Platinum); `canOpen` says whether their page is open to the caller. */
export interface UplinePerson {
  id: string;
  firstName: string | null;
  lastName: string | null;
  partnerNumber: string | null;
  partnerCountry: string | null;
  email: string | null;
  phone: string | null;
  canOpen: boolean;
}

export interface MyProfile {
  id: string;
  email: string;
  emailVerified: boolean;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  socialLinks: SocialLinks;
  partnerNumber: string | null;
  partnerCountry: string | null;
  state: AccountState;
  profileCompletedAt: string | null;
  consentsAcceptedAt: string | null;
  recommender: UplinePerson | null;
  platinum: UplinePerson | null;
}

export type InvitationKind = "PARTNER" | "PLATINUM";
export type InvitationStatus = "PENDING" | "USED" | "EXPIRED";

export interface Invitation {
  id: string;
  kind: InvitationKind;
  recipientEmail: string | null;
  recipientPhone: string | null;
  locale: string;
  createdAt: string;
  expiresAt: string;
  status: InvitationStatus;
}

export interface InvitationPreview {
  kind: InvitationKind;
  recipientEmail: string | null;
  recipientPhone: string | null;
  locale: string;
  expiresAt: string;
  /** ISO codes the form offers for the Partner number (decision 92). */
  partnerCountries: string[];
  /** A link from the waiting room fixes the number and country (decision 101). */
  prefillPartnerNumber: string | null;
  prefillPartnerCountry: string | null;
  lockedPartnerNumber: string | null;
  lockedPartnerCountry: string | null;
}

/** Display name of an account: the name when known, the e-mail otherwise. */
export function displayName(
  account: Pick<Account, "firstName" | "lastName" | "email">,
): string {
  const name = [account.firstName, account.lastName].filter(Boolean).join(" ");
  return name || account.email;
}

/** Where an imported person goes (decision 96). */
export type ImportPlacement = "FILE" | "EXISTING" | "ANCHOR";

export interface StructureImportRow {
  line: number;
  partnerNumber: string | null;
  sponsorNumber: string | null;
  country: string | null;
  countryName: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  /** A reason code (`import.skip.*`), or null when the row is imported. */
  skip: string | null;
  /** Why the person goes to the waiting room (`email_missing`, `email_taken`), else null. */
  waiting: string | null;
  placement: ImportPlacement | null;
  recommenderNumber: string | null;
  recommenderId: string | null;
}

export interface StructureImport {
  rows: StructureImportRow[];
  created: number;
  skipped: number;
  waiting: number;
}

/** A person of an import waiting for an invitation (decision 101). */
export interface ImportWaitingEntry {
  id: string;
  firstName: string | null;
  lastName: string | null;
  partnerNumber: string;
  partnerCountry: string;
  phone: string | null;
  reason: string;
  createdAt: string;
}

export interface AccountSetupPreview {
  email: string;
  expiresAt: string;
}

/** Name with the country and Partner number, for lists a person is picked from. */
export function personOptionLabel(
  person: Pick<Account, "firstName" | "lastName" | "email" | "partnerNumber" | "partnerCountry">,
): string {
  const name = displayName(person);
  return person.partnerNumber
    ? `${name} - ${person.partnerCountry} ${person.partnerNumber}`
    : name;
}

export interface LocalizedText {
  locale: string;
  text: string;
}

export interface ConsentText {
  id: string;
  kind: string;
  version: number;
  content: LocalizedText[];
  createdAt: string;
}

export interface Interest {
  id: string;
  name: string;
  active: boolean;
}

export interface ContactSettings {
  caretakerEmails: { previous: boolean; next: boolean; person: boolean };
  controller: Record<string, string> | null;
  consentTexts: ConsentText[];
  interests: Interest[];
  missing: string[];
}

export interface Contact {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  socialLinks: SocialLinks;
  locale: string;
  stage: "CONTACT" | "CUSTOMER" | "PARTNER";
  amwayCustomerNumber: string | null;
  amwayCustomerCountry: string | null;
  confirmed: boolean;
  /** Set in the last week before an unconfirmed entry is removed. */
  deletionInDays: number | null;
  inherited: boolean;
  createdAt: string;
  interestIds: string[];
  caretakerName: string | null;
}

export interface ContactsOverview {
  contacts: Contact[];
  interests: Interest[];
  countries: string[];
  former: {
    id: string;
    name: string;
    events: { kind: ContactEventKind; happenedOn: string }[];
  }[];
  departures: {
    id: string;
    name: string;
    createdAt: string;
    events: { kind: ContactEventKind; happenedOn: string }[];
  }[];
  formNotices: { id: string; kind: string; name: string; createdAt: string }[];
  canCreate: boolean;
  ready: boolean;
  rulesToAccept: ConsentText | null;
  rulesPublished: boolean;
}

export type ContactEventKind = "BOM" | "POM" | "QMRA";

export interface ContactEvent {
  id: string;
  kind: ContactEventKind;
  /** YYYY-MM-DD. */
  happenedOn: string;
  testConsent: boolean;
  partnerName: string | null;
  canChange: boolean;
}

export interface ContactCard {
  events: ContactEvent[];
  canAddEvent: boolean;
  canHandOver: boolean;
  consents: { kind: string; version: number; givenAt: string; withdrawn: boolean }[];
  contact: Contact;
  infoMessage: string | null;
  canDelete: boolean;
  canInvite: boolean;
  partnerCountries: string[];
}

export interface PublicContactForm {
  partnerName: string;
  controller: Record<string, string>;
  texts: ConsentText[];
}

export interface MyContactForm {
  blocked: string | null;
  url: string | null;
  qrCode: string | null;
}

export interface GuestMode {
  /** Null when the form stopped being available after the phone was locked. */
  form: PublicContactForm | null;
  passkey: boolean;
}

export interface MessageText {
  kind: string;
  version: number;
  createdAt: string | null;
  placeholders: string[];
  required: string[];
  content: { locale: string; subject: string; body: string }[];
}

export interface MessagePreview {
  subject: string;
  text: string;
}

export interface MyData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  locale: string;
  partnerName: string;
  needsAcceptance: boolean;
  consents: { kind: string; textId: string; given: boolean }[];
  events: {
    kind: ContactEventKind;
    happenedOn: string;
    testConsent: boolean;
    partnerName: string;
  }[];
}

export interface ReassignableContacts {
  contacts: { id: string; name: string }[];
  recipients: { id: string; name: string }[];
}
