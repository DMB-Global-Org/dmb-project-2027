import { Field, ID, InputType, Int, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class DataControllerModel {
  @Field()
  name!: string;

  @Field()
  street!: string;

  @Field()
  postalCode!: string;

  @Field()
  city!: string;

  @Field()
  country!: string;

  /** Tax or register number. */
  @Field()
  registryNumber!: string;

  @Field()
  email!: string;

  /** Empty when the company gives none. */
  @Field()
  phone!: string;
}

@InputType()
export class DataControllerInput {
  @Field()
  name!: string;

  @Field()
  street!: string;

  @Field()
  postalCode!: string;

  @Field()
  city!: string;

  @Field()
  country!: string;

  @Field()
  registryNumber!: string;

  @Field()
  email!: string;

  @Field(() => String, { nullable: true })
  phone?: string | null;
}

@ObjectType()
export class LocalizedText {
  @Field()
  locale!: string;

  @Field()
  text!: string;
}

@InputType()
export class LocalizedTextInput {
  @Field()
  locale!: string;

  @Field()
  text!: string;
}

/** The version of a text that applies now. */
@ObjectType()
export class ConsentTextModel {
  @Field(() => ID)
  id!: string;

  @Field()
  kind!: string;

  @Field(() => Int)
  version!: number;

  @Field(() => [LocalizedText])
  content!: LocalizedText[];

  @Field(() => Date)
  createdAt!: Date;
}

@ObjectType()
export class InterestModel {
  @Field(() => ID)
  id!: string;

  @Field()
  name!: string;

  @Field()
  active!: boolean;
}

@ObjectType()
export class CaretakerEmailsModel {
  @Field()
  previous!: boolean;

  @Field()
  next!: boolean;

  @Field()
  person!: boolean;
}

@ObjectType()
export class ContactSettings {
  @Field(() => CaretakerEmailsModel)
  caretakerEmails!: CaretakerEmailsModel;

  @Field(() => DataControllerModel, { nullable: true })
  controller!: DataControllerModel | null;

  @Field(() => [ConsentTextModel])
  consentTexts!: ConsentTextModel[];

  @Field(() => [InterestModel])
  interests!: InterestModel[];

  /** What is still missing before a person can register through a form. */
  @Field(() => [String])
  missing!: string[];
}
