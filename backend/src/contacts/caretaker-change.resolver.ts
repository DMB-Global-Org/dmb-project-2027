import {
  Args,
  Context,
  Field,
  Mutation,
  ObjectType,
  Query,
  Resolver,
} from '@nestjs/graphql';
import type { GqlContext } from '../auth/auth.types.js';
import { requestMeta } from '../auth/cookies.js';
import { Public } from '../auth/public.decorator.js';
import { CaretakerChangeService } from './caretaker-change.service.js';

@ObjectType()
export class CaretakerChangeOffer {
  @Field()
  partnerName!: string;
}

const short = (token: string) => token.slice(0, 200);

/** All public: the link from the e-mail is the only key. */
@Resolver()
export class CaretakerChangeResolver {
  constructor(private readonly changes: CaretakerChangeService) {}

  @Public()
  @Query(() => CaretakerChangeOffer, { nullable: true })
  caretakerChange(
    @Args('token') token: string,
  ): Promise<CaretakerChangeOffer | null> {
    return this.changes.offer(short(token));
  }

  @Public()
  @Mutation(() => Boolean)
  acceptCaretakerChange(
    @Args('token') token: string,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    return this.changes.accept(short(token), requestMeta(ctx.req));
  }
}
