import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import { z } from 'zod';
import type { AuthContext, GqlContext } from '../auth/auth.types.js';
import { requestMeta } from '../auth/cookies.js';
import { RequireAuth } from '../auth/current-actor.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { appError } from '../common/graphql-error.js';
import { SUPPORTED_LOCALES } from '../common/locales.js';
import { MESSAGE_KINDS } from '../db/schema/index.js';
import { ContactMailService } from './contact-mail.service.js';
import {
  MessageInput,
  MessagePreview,
  MessageText,
} from './contact-message.models.js';

const kindSchema = z.enum(MESSAGE_KINDS);
const messageSchema = z.object({
  locale: z.enum(SUPPORTED_LOCALES),
  subject: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[^\r\n]*$/),
  body: z.string().trim().min(1).max(5000),
});

function parseKind(value: string) {
  const parsed = kindSchema.safeParse(value);
  if (!parsed.success) {
    throw appError('VALIDATION_FAILED', { field: 'kind' });
  }
  return parsed.data;
}

function parseMessage(value: MessageInput) {
  const parsed = messageSchema.safeParse(value);
  if (!parsed.success) {
    throw appError('VALIDATION_FAILED', { field: value.locale });
  }
  return parsed.data;
}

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

  @Query(() => [MessageText])
  messageTexts(@RequireAuth() auth: AuthContext): Promise<MessageText[]> {
    return this.mail.texts(auth);
  }

  @Mutation(() => MessageText)
  saveMessageText(
    @Args('kind') kind: string,
    @Args('content', { type: () => [MessageInput] }) content: MessageInput[],
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<MessageText> {
    const byLocale = Object.fromEntries(
      content.map((c) => {
        const { locale, ...message } = parseMessage(c);
        return [locale, message];
      }),
    );
    const missing = SUPPORTED_LOCALES.find((l) => !byLocale[l]);
    if (missing) throw appError('VALIDATION_FAILED', { field: missing });
    return this.mail.save(
      auth,
      parseKind(kind),
      byLocale,
      requestMeta(ctx.req),
    );
  }

  @Query(() => MessagePreview)
  previewMessageText(
    @Args('kind') kind: string,
    @Args('message') message: MessageInput,
    @RequireAuth() auth: AuthContext,
  ): Promise<MessagePreview> {
    const { locale, ...content } = parseMessage(message);
    return this.mail.preview(auth, parseKind(kind), locale, content);
  }

  @Mutation(() => Boolean)
  async sendTestMessage(
    @Args('kind') kind: string,
    @Args('message') message: MessageInput,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    const { locale, ...content } = parseMessage(message);
    await this.mail.sendTest(
      auth,
      parseKind(kind),
      locale,
      content,
      requestMeta(ctx.req),
    );
    return true;
  }
}
