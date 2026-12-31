import { Field, InputType, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class MyConsent {
  @Field()
  kind!: string;

  /** The current wording. */
  @Field()
  textId!: string;

  @Field()
  given!: boolean;
}

/** A contact's own record, opened with a link from an e-mail. */
@ObjectType()
export class MyData {
  @Field()
  firstName!: string;

  @Field()
  lastName!: string;

  @Field()
  email!: string;

  @Field()
  phone!: string;

  @Field()
  locale!: string;

  /** The Partner who looks after the person, by name. */
  @Field()
  partnerName!: string;

  /** Age and regulations are still to be accepted before any consent. */
  @Field()
  needsAcceptance!: boolean;

  @Field(() => [MyConsent])
  consents!: MyConsent[];
}

@InputType()
export class MyDataInput {
  @Field()
  firstName!: string;

  @Field()
  lastName!: string;

  @Field()
  email!: string;

  @Field()
  phone!: string;

  @Field()
  locale!: string;
}
