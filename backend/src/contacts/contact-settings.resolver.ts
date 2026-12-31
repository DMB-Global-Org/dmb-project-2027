import { Args, Context, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import type { z } from 'zod';
import type { AuthContext, GqlContext } from '../auth/auth.types.js';
import { requestMeta } from '../auth/cookies.js';
import { RequireAuth } from '../auth/current-actor.decorator.js';
import { firstInvalidField, parseId } from '../common/field-schemas.js';
import { appError } from '../common/graphql-error.js';
import {
  ConsentTextModel,
  ContactSettings,
  DataControllerInput,
  InterestModel,
  LocalizedTextInput,
} from './contact-settings.models.js';
import {
  consentContentSchema,
  consentTextKindSchema,
  dataControllerSchema,
  interestNameSchema,
} from './contact-settings.schemas.js';
import { ContactSettingsService } from './contact-settings.service.js';

function parse<T>(schema: z.ZodType<T>, value: unknown, field?: string): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw appError('VALIDATION_FAILED', {
      field: field ?? firstInvalidField(parsed.error),
    });
  }
  return parsed.data;
}

@Resolver(() => ContactSettings)
export class ContactSettingsResolver {
  constructor(private readonly settings: ContactSettingsService) {}

  @Query(() => ContactSettings)
  contactSettings(@RequireAuth() auth: AuthContext): Promise<ContactSettings> {
    return this.settings.settings(auth);
  }

  @Mutation(() => Boolean)
  async saveDataController(
    @Args('input') input: DataControllerInput,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    const value = parse(dataControllerSchema, input);
    await this.settings.saveController(auth, value, requestMeta(ctx.req));
    return true;
  }

  @Mutation(() => Boolean)
  async saveCaretakerEmails(
    @Args('previous') previous: boolean,
    @Args('next') next: boolean,
    @Args('person') person: boolean,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.settings.saveCaretakerEmails(
      auth,
      { previous, next, person },
      requestMeta(ctx.req),
    );
    return true;
  }

  @Mutation(() => ConsentTextModel)
  publishConsentText(
    @Args('kind') kind: string,
    @Args('content', { type: () => [LocalizedTextInput] })
    content: LocalizedTextInput[],
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<ConsentTextModel> {
    const byLocale = Object.fromEntries(content.map((c) => [c.locale, c.text]));
    return this.settings.publishText(
      auth,
      parse(consentTextKindSchema, kind, 'kind'),
      parse(consentContentSchema, byLocale),
      requestMeta(ctx.req),
    );
  }

  /** Without `id` a new item; `active: false` switches one off. */
  @Mutation(() => InterestModel)
  saveInterest(
    @Args('name') name: string,
    @Args('active') active: boolean,
    @Args('id', { type: () => ID, nullable: true }) id: string | null,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<InterestModel> {
    return this.settings.saveInterest(
      auth,
      {
        id: id ? parseId(id) : null,
        name: parse(interestNameSchema, name, 'name'),
        active,
      },
      requestMeta(ctx.req),
    );
  }
}
