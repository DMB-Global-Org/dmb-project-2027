import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import type { GqlContext } from '../auth/auth.types.js';
import { requestMeta } from '../auth/cookies.js';
import { Public } from '../auth/public.decorator.js';
import { ContactMailService } from './contact-mail.service.js';

@Resolver()
export class ContactMessageResolver {
  constructor(private readonly mail: ContactMailService) {}

  /** Public: whoever got the e-mail has no account. */
  @Public()
  @Mutation(() => Boolean)
  confirmContactEmail(
    @Args('token') token: string,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    return this.mail.confirm(token.slice(0, 100), requestMeta(ctx.req));
  }
}
