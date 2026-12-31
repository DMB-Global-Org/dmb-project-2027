import { Field, ID, InputType, Int, ObjectType } from '@nestjs/graphql';
import { ConsentTextModel, InterestModel } from './contact-settings.models.js';
import {
  SocialLinksInput,
  SocialLinksModel,
} from '../common/social-links.models.js';

@ObjectType()
export class Contact {
  @Field(() => ID)
  id!: string;

  @Field()
  firstName!: string;

  @Field(() => String, { nullable: true })
  lastName!: string | null;

  @Field(() => String, { nullable: true })
  email!: string | null;

  @Field(() => String, { nullable: true })
  phone!: string | null;

  @Field(() => SocialLinksModel)
  socialLinks!: SocialLinksModel;

  @Field()
  locale!: string;

  @Field()
  stage!: string;

  @Field(() => String, { nullable: true })
  amwayCustomerNumber!: string | null;

  @Field(() => String, { nullable: true })
  amwayCustomerCountry!: string | null;

  /** The person confirmed their e-mail. */
  @Field()
  confirmed!: boolean;

  /** Set during the last week before an unconfirmed entry is removed. */
  @Field(() => Int, { nullable: true })
  deletionInDays!: number | null;

  /** Passed to the caller from a removed account and not opened yet. */
  @Field()
  inherited!: boolean;

  @Field(() => Date)
  createdAt!: Date;

  @Field(() => [ID])
  interestIds!: string[];

  /** For the SuperAdministrator, who sees everybody's contacts. */
  @Field(() => String, { nullable: true })
  caretakerName!: string | null;
}

/** A consent the person gave, with the version of its wording. */
@ObjectType()
export class ContactConsent {
  @Field()
  kind!: string;

  @Field(() => Int)
  version!: number;

  @Field(() => Date)
  givenAt!: Date;

  @Field()
  withdrawn!: boolean;
}

/** Somebody who filled in the caller's form and is in dMb already. */
@ObjectType()
export class ContactFormNotice {
  @Field(() => ID)
  id!: string;

  @Field()
  kind!: string;

  @Field()
  name!: string;

  @Field(() => Date)
  createdAt!: Date;
}

/** A meeting or test that took place (decision 160). */
@ObjectType()
export class ContactEvent {
  @Field(() => ID)
  id!: string;

  @Field()
  kind!: string;

  /** YYYY-MM-DD. */
  @Field()
  happenedOn!: string;

  /** QMRA: the consent to the test is there. */
  @Field()
  testConsent!: boolean;

  /** For the SuperAdministrator only; a care Partner sees no names (143). */
  @Field(() => String, { nullable: true })
  partnerName!: string | null;

  /** Recorded by the caller, who is still the care Partner. */
  @Field()
  canChange!: boolean;
}

@InputType()
export class ContactEventInput {
  @Field()
  kind!: string;

  @Field()
  happenedOn!: string;

  @Field(() => Boolean, { nullable: true })
  testConsent?: boolean | null;
}

@ObjectType()
export class ContactCard {
  @Field(() => [ContactConsent])
  consents!: ContactConsent[];

  @Field(() => [ContactEvent])
  events!: ContactEvent[];

  @Field()
  canAddEvent!: boolean;

  @Field()
  canHandOver!: boolean;

  @Field(() => Contact)
  contact!: Contact;

  /** The message to copy, in the person's language. */
  @Field(() => String, { nullable: true })
  infoMessage!: string | null;

  @Field()
  canDelete!: boolean;

  /** Whether the caller can send this person a registration link. */
  @Field()
  canInvite!: boolean;

  /** Countries of the Partner number for that link. */
  @Field(() => [String])
  partnerCountries!: string[];
}

@ObjectType()
export class ContactDepartureEvent {
  @Field()
  kind!: string;

  @Field()
  happenedOn!: string;
}

/** A person who registered under another sponsor (decision 151). */
@ObjectType()
export class ContactDeparture {
  @Field(() => ID)
  id!: string;

  @Field()
  name!: string;

  /** The events the caller recorded themselves (decision 143). */
  @Field(() => [ContactDepartureEvent])
  events!: ContactDepartureEvent[];

  @Field(() => Date)
  createdAt!: Date;
}

/** Somebody the caller looked after once (decision 143). */
@ObjectType()
export class FormerContact {
  @Field(() => ID)
  id!: string;

  @Field()
  name!: string;

  /** The events the caller recorded themselves. */
  @Field(() => [ContactDepartureEvent])
  events!: ContactDepartureEvent[];
}

@ObjectType()
export class ContactsOverview {
  @Field(() => [FormerContact])
  former!: FormerContact[];

  @Field(() => [Contact])
  contacts!: Contact[];

  /** The whole catalog; switched-off items cannot be newly assigned. */
  @Field(() => [InterestModel])
  interests!: InterestModel[];

  @Field(() => [String])
  countries!: string[];

  @Field(() => [ContactDeparture])
  departures!: ContactDeparture[];

  @Field(() => [ContactFormNotice])
  formNotices!: ContactFormNotice[];

  @Field()
  canCreate!: boolean;

  /** False until the data controller is filled in. */
  @Field()
  ready!: boolean;

  /** The rules the caller still has to accept; null once accepted. */
  @Field(() => ConsentTextModel, { nullable: true })
  rulesToAccept!: ConsentTextModel | null;

  @Field()
  rulesPublished!: boolean;
}

@InputType()
export class ContactInput {
  @Field()
  firstName!: string;

  @Field(() => String, { nullable: true })
  lastName?: string | null;

  @Field(() => String, { nullable: true })
  email?: string | null;

  @Field(() => String, { nullable: true })
  phone?: string | null;

  @Field(() => SocialLinksInput, { nullable: true })
  socialLinks?: SocialLinksInput | null;

  @Field()
  locale!: string;

  @Field(() => String, { nullable: true })
  stage?: string | null;

  @Field(() => String, { nullable: true })
  amwayCustomerNumber?: string | null;

  @Field(() => String, { nullable: true })
  amwayCustomerCountry?: string | null;

  @Field(() => [ID], { nullable: true })
  interestIds?: string[] | null;

  /** Save although somebody with this phone is in dMb already. */
  @Field(() => Boolean, { nullable: true })
  confirmPhone?: boolean | null;
}
