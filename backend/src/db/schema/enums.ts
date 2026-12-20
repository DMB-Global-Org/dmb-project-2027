import { appSchema } from './app.schema.js';

// Amway qualifications (the account's "role"), linear: a higher one includes
// the access of the lower ones (decision 122). EMERALD and DIAMOND are
// Platinum levels: only the head of an organization has them (decision 123). Being an Administrator is a
// separate flag on the account; the SuperAdministrator is a system account
// (`accounts.isSuperAdmin`), so neither is a qualification.
export const ROLES = [
  'GENERAL',
  'FOUNDATION',
  'BUILDER',
  'SILVER',
  'PLATINUM',
  'EMERALD',
  'DIAMOND',
] as const;
export type Role = (typeof ROLES)[number];

// Values of the PostgreSQL enum. ADMINISTRATOR and SUPER_ADMINISTRATOR stay in
// it because values cannot be removed additively (decision 89); code no longer
// uses them (decision 122).
export const DB_ROLES = [
  'GENERAL',
  'FOUNDATION',
  'BUILDER',
  'SILVER',
  'PLATINUM',
  'ADMINISTRATOR',
  'SUPER_ADMINISTRATOR',
  'EMERALD',
  'DIAMOND',
] as const;
export const roleEnum = appSchema.enum('role', DB_ROLES);

// Informational status maintained by the direct Platinum (independent of role).
export const PARTNER_STATUSES = [
  'INACTIVE',
  'ACTIVE',
  'LEADER_CLUB',
  'GO_MAGIC',
  'DIAMOND_SCHOOL',
] as const;
export type PartnerStatus = (typeof PARTNER_STATUSES)[number];
export const partnerStatusEnum = appSchema.enum(
  'partner_status',
  PARTNER_STATUSES,
);

// Account lifecycle; separate from PartnerStatus (decisions 65 and 73).
export const ACCOUNT_STATES = [
  'PENDING_ACTIVATION',
  'ACTIVE',
  'DEACTIVATED',
] as const;
export type AccountState = (typeof ACCOUNT_STATES)[number];
export const accountStateEnum = appSchema.enum('account_state', ACCOUNT_STATES);

// What an invitation creates: an ordinary Partner inside an existing
// organization, or the Platinum at the root of a brand-new one (decision 68).
export const INVITATION_KINDS = ['PARTNER', 'PLATINUM'] as const;
export type InvitationKind = (typeof INVITATION_KINDS)[number];
export const invitationKindEnum = appSchema.enum(
  'invitation_kind',
  INVITATION_KINDS,
);

// Delivery state of an outgoing message in the outbox.
export const NOTIFICATION_STATUSES = ['PENDING', 'SENT', 'FAILED'] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];
export const notificationStatusEnum = appSchema.enum(
  'notification_status',
  NOTIFICATION_STATUSES,
);
