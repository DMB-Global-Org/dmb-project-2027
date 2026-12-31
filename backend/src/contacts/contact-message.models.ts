import { Field, InputType, Int, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class LocalizedMessage {
  @Field()
  locale!: string;

  @Field()
  subject!: string;

  @Field()
  body!: string;
}

@ObjectType()
export class MessageText {
  @Field()
  kind!: string;

  /** 0 while the built-in draft is in use. */
  @Field(() => Int)
  version!: number;

  @Field(() => Date, { nullable: true })
  createdAt!: Date | null;

  @Field(() => [String])
  placeholders!: string[];

  @Field(() => [String])
  required!: string[];

  @Field(() => [LocalizedMessage])
  content!: LocalizedMessage[];
}

@ObjectType()
export class MessagePreview {
  @Field()
  subject!: string;

  @Field()
  text!: string;
}

@InputType()
export class MessageInput {
  @Field()
  locale!: string;

  @Field()
  subject!: string;

  @Field()
  body!: string;
}
