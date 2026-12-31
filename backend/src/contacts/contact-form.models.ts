import { Field, InputType, ObjectType } from '@nestjs/graphql';
import {
  ConsentTextModel,
  DataControllerModel,
} from './contact-settings.models.js';

/** What the public page of a QR code shows. */
@ObjectType()
export class PublicContactForm {
  @Field()
  partnerName!: string;

  @Field(() => DataControllerModel)
  controller!: DataControllerModel;

  @Field(() => [ConsentTextModel])
  texts!: ConsentTextModel[];
}

/** The caller's own QR code. */
@ObjectType()
export class MyContactForm {
  /** Null when the caller may have a code; otherwise why not. */
  @Field(() => String, { nullable: true })
  blocked!: string | null;

  @Field(() => String, { nullable: true })
  url!: string | null;

  /** The same address as a QR code, a PNG data URL large enough to print. */
  @Field(() => String, { nullable: true })
  qrCode!: string | null;
}

@InputType()
export class ContactFormInput {
  @Field()
  code!: string;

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

  @Field()
  ageConfirmed!: boolean;

  @Field()
  accepted!: boolean;

  @Field()
  marketingEmail!: boolean;

  @Field()
  marketingPartner!: boolean;

  @Field(() => [String])
  textIds!: string[];
}
