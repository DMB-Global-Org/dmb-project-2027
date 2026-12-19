import { Field, InputType, ObjectType } from '@nestjs/graphql';

@InputType()
export class SendEmailCodeInput {
  @Field()
  token!: string;

  @Field()
  email!: string;
}

@InputType()
export class ConfirmEmailCodeInput {
  @Field()
  token!: string;

  @Field()
  email!: string;

  @Field()
  code!: string;
}

/** When a sent code stops working and when another may be requested. */
@ObjectType()
export class EmailCodeSent {
  @Field(() => Date)
  expiresAt!: Date;

  @Field(() => Date)
  resendAt!: Date;
}
