import { Field, InputType, ObjectType, OmitType } from '@nestjs/graphql';
import {
  ContactFormInput,
  PublicContactForm,
} from '../contacts/contact-form.models.js';

/** What the locked phone shows (decision 136). */
@ObjectType()
export class GuestMode {
  /** Null when the form stopped being available after the phone was locked. */
  @Field(() => PublicContactForm, { nullable: true })
  form!: PublicContactForm | null;

  /** The owner has a passkey to unlock with. */
  @Field()
  passkey!: boolean;
}

@InputType()
export class GuestFormInput extends OmitType(ContactFormInput, [
  'code',
] as const) {}
