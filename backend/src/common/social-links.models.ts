import { Field, InputType, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class SocialLinksModel {
  @Field(() => String, { nullable: true })
  tiktok?: string;

  @Field(() => String, { nullable: true })
  x?: string;

  @Field(() => String, { nullable: true })
  instagram?: string;

  @Field(() => String, { nullable: true })
  facebook?: string;

  @Field(() => String, { nullable: true })
  linkedin?: string;
}

@InputType()
export class SocialLinksInput {
  @Field(() => String, { nullable: true })
  tiktok?: string | null;

  @Field(() => String, { nullable: true })
  x?: string | null;

  @Field(() => String, { nullable: true })
  instagram?: string | null;

  @Field(() => String, { nullable: true })
  facebook?: string | null;

  @Field(() => String, { nullable: true })
  linkedin?: string | null;
}
