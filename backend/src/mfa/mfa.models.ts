import {
  Field,
  GraphQLISODateTime,
  ID,
  InputType,
  Int,
  ObjectType,
} from '@nestjs/graphql';
import { Viewer } from '../auth/viewer.model.js';

@ObjectType()
export class SecondFactorChallenge {
  /** Proves the first step; sent back with the code. */
  @Field()
  token!: string;

  @Field()
  codeSent!: boolean;

  @Field()
  passkey!: boolean;

  @Field()
  totp!: boolean;

  @Field(() => String, { nullable: true })
  totpName!: string | null;

  @Field()
  emailAllowed!: boolean;

  @Field(() => GraphQLISODateTime)
  resendAt!: Date;
}

/** The browser's answer to a `PasskeyRequest`. */
@InputType()
export class PasskeyProofInput {
  @Field()
  token!: string;

  /** The JSON returned by the browser. */
  @Field()
  response!: string;
}

@ObjectType()
export class PasskeyRequest {
  @Field()
  token!: string;

  /** JSON options for the browser. */
  @Field()
  options!: string;
}

@ObjectType()
export class TotpSetup {
  @Field()
  secret!: string;

  @Field()
  qrCode!: string;
}

@ObjectType()
export class Passkey {
  @Field(() => ID)
  id!: string;

  @Field()
  name!: string;

  @Field(() => GraphQLISODateTime)
  createdAt!: Date;

  @Field(() => GraphQLISODateTime, { nullable: true })
  lastUsedAt!: Date | null;

  /** Synchronised to other devices of the holder (e.g. iCloud Keychain). */
  @Field()
  backedUp!: boolean;

  /** The WebAuthn id, to tell the holder's browser that a key was removed. */
  @Field()
  credentialId!: string;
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
export class TrustedDeviceInfo {
  @Field(() => ID)
  id!: string;

  @Field(() => String, { nullable: true })
  browser!: string | null;

  @Field(() => String, { nullable: true })
  system!: string | null;

  @Field(() => GraphQLISODateTime)
  addedAt!: Date;

  @Field(() => GraphQLISODateTime)
  expiresAt!: Date;

  /** The browser that is asking. */
  @Field()
  current!: boolean;
}

@ObjectType()
export class TotpApp {
  @Field(() => String, { nullable: true })
  name!: string | null;

  @Field(() => GraphQLISODateTime)
  addedAt!: Date;

  @Field(() => GraphQLISODateTime, { nullable: true })
  lastUsedAt!: Date | null;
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

  @Field(() => [TrustedDeviceInfo])
  trustedDeviceList!: TrustedDeviceInfo[];

  @Field()
  thisDeviceTrusted!: boolean;

  @Field()
  emailCodeEnabled!: boolean;

  @Field(() => [Passkey])
  passkeys!: Passkey[];

  @Field()
  passkeyRpId!: string;

  /** False when the server has no key to encrypt secrets with. */
  @Field()
  totpAvailable!: boolean;

  @Field(() => TotpApp, { nullable: true })
  totpApp!: TotpApp | null;
}
