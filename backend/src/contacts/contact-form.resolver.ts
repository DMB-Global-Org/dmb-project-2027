import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import type { AuthContext, GqlContext } from '../auth/auth.types.js';
import { requestMeta } from '../auth/cookies.js';
import { RequireAuth } from '../auth/current-actor.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { firstInvalidField } from '../common/field-schemas.js';
import { appError } from '../common/graphql-error.js';
import {
  ContactFormInput,
  MyContactForm,
  PublicContactForm,
} from './contact-form.models.js';
import { contactFormSchema } from './contact-form.schemas.js';
import { ContactFormService } from './contact-form.service.js';

@Resolver()
export class ContactFormResolver {
  constructor(private readonly form: ContactFormService) {}

  @Query(() => MyContactForm)
  myContactForm(@RequireAuth() auth: AuthContext): Promise<MyContactForm> {
    return this.form.mine(auth);
  }

  @Mutation(() => MyContactForm)
  renewContactForm(
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<MyContactForm> {
    return this.form.renew(auth, requestMeta(ctx.req));
  }

  @Mutation(() => Boolean)
  async revokeContactForm(
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.form.revoke(auth, requestMeta(ctx.req));
    return true;
  }

  @Public()
  @Query(() => PublicContactForm, { nullable: true })
  contactForm(@Args('code') code: string): Promise<PublicContactForm | null> {
    return this.form.open(code.slice(0, 100));
  }

  @Public()
  @Mutation(() => Boolean)
  async submitContactForm(
    @Args('input') input: ContactFormInput,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    const parsed = contactFormSchema.safeParse(input);
    if (!parsed.success) {
      throw appError('VALIDATION_FAILED', {
        field: firstInvalidField(parsed.error),
      });
    }
    await this.form.submit(parsed.data, requestMeta(ctx.req));
    return true;
  }
}
