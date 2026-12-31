import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import { z } from 'zod';
import type { GqlContext } from '../auth/auth.types.js';
import { requestMeta } from '../auth/cookies.js';
import { Public } from '../auth/public.decorator.js';
import { email, firstInvalidField } from '../common/field-schemas.js';
import { appError } from '../common/graphql-error.js';
import { PublicContactForm } from './contact-form.models.js';
import { ContactFormService } from './contact-form.service.js';
import { MyData, MyDataInput } from './self-service.models.js';
import { myDataSchema } from './self-service.schemas.js';
import { MARKETING_KINDS, SelfService } from './self-service.service.js';

const short = (token: string) => token.slice(0, 100);
const kindSchema = z.enum(MARKETING_KINDS);

/** All public: the link from the e-mail is the only key. */
@Resolver()
export class SelfServiceResolver {
  constructor(
    private readonly self: SelfService,
    private readonly form: ContactFormService,
  ) {}

  /** The wording and the controller shown next to one's own data. */
  @Public()
  @Query(() => PublicContactForm, { nullable: true })
  myDataTexts(): Promise<PublicContactForm | null> {
    return this.form.texts();
  }

  @Public()
  @Mutation(() => Boolean)
  async requestMyDataLink(
    @Args('email') address: string,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    const parsed = email.safeParse(address);
    if (!parsed.success) {
      throw appError('VALIDATION_FAILED', { field: 'email' });
    }
    await this.self.requestLink(parsed.data, requestMeta(ctx.req));
    return true;
  }

  @Public()
  @Mutation(() => MyData, { nullable: true })
  openMyData(
    @Args('token') token: string,
    @Context() ctx: GqlContext,
  ): Promise<MyData | null> {
    return this.self.open(short(token), requestMeta(ctx.req));
  }

  /** True when a link to the new address is on its way. */
  @Public()
  @Mutation(() => Boolean)
  updateMyData(
    @Args('token') token: string,
    @Args('input') input: MyDataInput,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    const parsed = myDataSchema.safeParse(input);
    if (!parsed.success) {
      throw appError('VALIDATION_FAILED', {
        field: firstInvalidField(parsed.error),
      });
    }
    return this.self.update(short(token), parsed.data, requestMeta(ctx.req));
  }

  @Public()
  @Mutation(() => MyData)
  setMyConsent(
    @Args('token') token: string,
    @Args('kind') kind: string,
    @Args('given') given: boolean,
    @Args('accepted') accepted: boolean,
    @Context() ctx: GqlContext,
  ): Promise<MyData> {
    const parsed = kindSchema.safeParse(kind);
    if (!parsed.success) {
      throw appError('VALIDATION_FAILED', { field: 'kind' });
    }
    return this.self.setConsent(
      short(token),
      parsed.data,
      given,
      accepted,
      requestMeta(ctx.req),
    );
  }

  @Public()
  @Mutation(() => Boolean)
  async deleteMyData(
    @Args('token') token: string,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.self.remove(short(token), requestMeta(ctx.req));
    return true;
  }
}
