import {
  Field,
  ID,
  InputType,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import {
  ACCOUNT_STATES,
  PARTNER_STATUSES,
  ROLES,
  type AccountState,
  type PartnerStatus,
  type Role,
} from '../db/schema/enums.js';
import {
  SocialLinksInput,
  SocialLinksModel,
} from '../common/social-links.models.js';

function enumObject<T extends string>(values: readonly T[]): { [K in T]: K } {
  return Object.fromEntries(values.map((v) => [v, v])) as { [K in T]: K };
}

export const RoleEnum = enumObject(ROLES);
registerEnumType(RoleEnum, { name: 'Role' });

export const PartnerStatusEnum = enumObject(PARTNER_STATUSES);
registerEnumType(PartnerStatusEnum, { name: 'PartnerStatus' });

export const AccountStateEnum = enumObject(ACCOUNT_STATES);
registerEnumType(AccountStateEnum, { name: 'AccountState' });

/** Actions the API can already perform on an account; the UI shows buttons for these. */
export const ACCOUNT_ACTIONS = [
  'ACTIVATE',
  'DEACTIVATE',
  'CHANGE_ROLE',
  'SET_ADMINISTRATOR',
  'CHANGE_STATUS',
  'UPDATE_ACCOUNT',
  'CHANGE_PARTNER_NUMBER',
  'CHANGE_RECOMMENDER',
  'REMOVE_FROM_STRUCTURE',
  'PROMOTE',
  'SEND_ACCOUNT_SETUP',
  'CHANGE_ACCOUNT_EMAIL',
  'RESET_SECOND_FACTOR',
] as const;
export type AccountAction = (typeof ACCOUNT_ACTIONS)[number];
export const AccountActionEnum = enumObject(ACCOUNT_ACTIONS);
registerEnumType(AccountActionEnum, { name: 'AccountAction' });

@ObjectType()
export class AccountNode {
  @Field(() => ID)
  id!: string;

  @Field()
  email!: string;

  /** The owner proved the address with a code (decision 116). */
  @Field()
  emailVerified!: boolean;

  @Field(() => String, { nullable: true })
  firstName!: string | null;

  @Field(() => String, { nullable: true })
  lastName!: string | null;

  @Field(() => String, { nullable: true })
  phone!: string | null;

  @Field(() => SocialLinksModel)
  socialLinks!: SocialLinksModel;

  @Field(() => String, { nullable: true })
  partnerNumber!: string | null;

  @Field(() => String, { nullable: true })
  partnerCountry!: string | null;

  @Field(() => RoleEnum)
  role!: Role;

  /** "Jest Administratorem" (decision 122). */
  @Field()
  isAdministrator!: boolean;

  @Field(() => PartnerStatusEnum)
  status!: PartnerStatus;

  @Field(() => AccountStateEnum)
  state!: AccountState;

  /** The owner gave every required piece of data and accepted the consents. */
  @Field()
  profileCompleted!: boolean;

  @Field(() => ID, { nullable: true })
  recommenderId!: string | null;

  /** The Platinum at the head of its organization. */
  @Field()
  isOrgRoot!: boolean;

  /**
   * The Platinum at the head of an organization detached from the one the
   * caller sees (decision 87): the caller sees only this marker, not the
   * organization below it.
   */
  @Field()
  detachedOrg!: boolean;

  /** When and by whom the organization was detached (only with `detachedOrg`). */
  @Field(() => Date, { nullable: true })
  promotedAt!: Date | null;

  @Field(() => ID, { nullable: true })
  promotedBy!: string | null;

  /** Removed from the structure (only a SuperAdministrator still sees such an account). */
  @Field()
  removed!: boolean;

  @Field(() => Date)
  createdAt!: Date;

  /** What the caller may do with this account (decided by the permission engine). */
  @Field(() => [AccountActionEnum])
  allowedActions!: AccountAction[];

  /** Roles the caller may give this account; empty when none. */
  @Field(() => [RoleEnum])
  assignableRoles!: Role[];

  /** The caller may import or invite people under this account (decisions 96, 110 and 112). */
  @Field()
  canReceiveImport!: boolean;

  /**
   * ISO codes the caller may set as the Partner number's country (decision
   * 92); filled only on the single-account view, when the number may change.
   */
  @Field(() => [String])
  partnerCountries!: string[];

  /**
   * The sponsor, filled only on the single-account view: for the owner always,
   * for others when the sponsor is within the caller's reach (decision 120).
   */
  @Field(() => UplinePerson, { nullable: true })
  recommender?: UplinePerson | null;

  /** The direct Platinum, filled only on the single-account view (decision 121). */
  @Field(() => UplinePerson, { nullable: true })
  platinum?: UplinePerson | null;

  /** Imported account whose holder has not set a password yet (decision 96). */
  @Field()
  awaitingSetup!: boolean;

  /** The last link to set the password that can still be used: when it was sent and until when it works. */
  @Field(() => Date, { nullable: true })
  setupLinkSentAt!: Date | null;

  @Field(() => Date, { nullable: true })
  setupLinkExpiresAt!: Date | null;
}

/** A person a member may be moved under (see `recommenderCandidates`). */
@ObjectType()
export class RecommenderCandidate {
  @Field(() => ID)
  id!: string;

  @Field()
  email!: string;

  @Field(() => String, { nullable: true })
  firstName!: string | null;

  @Field(() => String, { nullable: true })
  lastName!: string | null;

  @Field(() => String, { nullable: true })
  partnerNumber!: string | null;

  @Field(() => String, { nullable: true })
  partnerCountry!: string | null;

  /** Depth below the top of what the caller sees (for the indentation of a list). */
  @Field(() => Int)
  depth!: number;
}

/** One line of the structure: the account and its depth below the caller (0 = caller). */
@ObjectType()
export class StructureEntry {
  @Field(() => Int)
  depth!: number;

  @Field(() => AccountNode)
  account!: AccountNode;
}

/** The caller's own data for the profile form. */
/** A person above an account (sponsor, direct Platinum), as far as the caller may know them. */
@ObjectType()
export class UplinePerson {
  @Field(() => ID)
  id!: string;

  @Field(() => String, { nullable: true })
  firstName!: string | null;

  @Field(() => String, { nullable: true })
  lastName!: string | null;

  @Field(() => String, { nullable: true })
  partnerNumber!: string | null;

  @Field(() => String, { nullable: true })
  partnerCountry!: string | null;

  /** For getting in touch, when known (decision 120). */
  @Field(() => String, { nullable: true })
  email!: string | null;

  @Field(() => String, { nullable: true })
  phone!: string | null;

  /** The caller may open the sponsor's account page (they are above or equal to them). */
  @Field()
  canOpen!: boolean;
}

@ObjectType()
export class MyProfile {
  @Field(() => ID)
  id!: string;

  @Field()
  email!: string;

  @Field()
  emailVerified!: boolean;

  @Field(() => String, { nullable: true })
  firstName!: string | null;

  @Field(() => String, { nullable: true })
  lastName!: string | null;

  @Field(() => String, { nullable: true })
  phone!: string | null;

  @Field(() => SocialLinksModel)
  socialLinks!: SocialLinksModel;

  @Field(() => String, { nullable: true })
  partnerNumber!: string | null;

  @Field(() => String, { nullable: true })
  partnerCountry!: string | null;

  @Field(() => AccountStateEnum)
  state!: AccountState;

  @Field(() => Date, { nullable: true })
  profileCompletedAt!: Date | null;

  @Field(() => Date, { nullable: true })
  consentsAcceptedAt!: Date | null;

  /** The owner always sees their own sponsor, even above the structure they see. */
  @Field(() => UplinePerson, { nullable: true })
  recommender!: UplinePerson | null;

  /** The direct Platinum; empty for the head of an organization without one above. */
  @Field(() => UplinePerson, { nullable: true })
  platinum!: UplinePerson | null;
}

@InputType()
export class UpdateProfileInput {
  @Field(() => String, { nullable: true })
  firstName?: string | null;

  @Field(() => String, { nullable: true })
  lastName?: string | null;

  @Field(() => String, { nullable: true })
  phone?: string | null;

  @Field(() => SocialLinksInput, { nullable: true })
  socialLinks?: SocialLinksInput | null;

  /** Accepts the terms and consents; cannot be withdrawn here. */
  @Field(() => Boolean, { nullable: true })
  acceptConsents?: boolean | null;
}

@InputType()
export class UpdateAccountDataInput {
  @Field(() => String, { nullable: true })
  firstName?: string | null;

  @Field(() => String, { nullable: true })
  lastName?: string | null;

  @Field(() => String, { nullable: true })
  phone?: string | null;
}

@InputType()
export class PartnerNumberInput {
  @Field(() => String, { nullable: true })
  country?: string | null;

  @Field()
  partnerNumber!: string;
}
