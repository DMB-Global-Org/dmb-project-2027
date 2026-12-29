import { Field, GraphQLISODateTime, Int, ObjectType } from '@nestjs/graphql';
import { Viewer } from '../auth/viewer.model.js';

@ObjectType()
export class SecondFactorChallenge {
  /** Proves the first step; sent back with the code. */
  @Field()
  token!: string;

  @Field()
  codeSent!: boolean;

  @Field(() => GraphQLISODateTime)
  resendAt!: Date;
}

/** Either signed in (`viewer`) or a second step to pass (`challenge`). */
@ObjectType()
export class SignInResult {
  @Field(() => Viewer, { nullable: true })
  viewer!: Viewer | null;

  @Field(() => SecondFactorChallenge, { nullable: true })
  challenge!: SecondFactorChallenge | null;
}

@ObjectType()
export class SecondFactorSettings {
  @Field()
  enabled!: boolean;

  @Field(() => GraphQLISODateTime, { nullable: true })
  enabledAt!: Date | null;

  @Field(() => Int)
  recoveryCodesLeft!: number;

  @Field(() => Int)
  trustedDevices!: number;

  @Field()
  thisDeviceTrusted!: boolean;
}
