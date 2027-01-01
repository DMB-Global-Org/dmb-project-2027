import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import { z } from 'zod';
import type { AuthContext, GqlContext } from '../auth/auth.types.js';
import { requestMeta } from '../auth/cookies.js';
import { RequireAuth } from '../auth/current-actor.decorator.js';
import { appError } from '../common/graphql-error.js';
import { SUPPORTED_LOCALES } from '../common/locales.js';
import { MESSAGE_KINDS, SYSTEM_MESSAGE_KINDS } from '../db/schema/index.js';
import {
  MessageInput,
  MessagePreview,
  MessageText,
} from '../contacts/contact-message.models.js';
import { MessageTextsService } from './message-texts.service.js';

const kindSchema = z.enum([...SYSTEM_MESSAGE_KINDS, ...MESSAGE_KINDS]);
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
export class MessageTextsResolver {
  constructor(private readonly messages: MessageTextsService) {}

  @Query(() => [MessageText])
  messageTexts(@RequireAuth() auth: AuthContext): Promise<MessageText[]> {
    return this.messages.texts(auth);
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
    return this.messages.save(
      auth,
      parseKind(kind),
      byLocale,
      requestMeta(ctx.req),
    );
  }

  /** Back to the built-in wording. */
  @Mutation(() => MessageText)
  resetMessageText(
    @Args('kind') kind: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<MessageText> {
    return this.messages.reset(auth, parseKind(kind), requestMeta(ctx.req));
  }

  @Query(() => MessagePreview)
  previewMessageText(
    @Args('kind') kind: string,
    @Args('message') message: MessageInput,
    @RequireAuth() auth: AuthContext,
  ): Promise<MessagePreview> {
    const { locale, ...content } = parseMessage(message);
    return this.messages.preview(auth, parseKind(kind), locale, content);
  }

  @Mutation(() => Boolean)
  async sendTestMessage(
    @Args('kind') kind: string,
    @Args('message') message: MessageInput,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    const { locale, ...content } = parseMessage(message);
    await this.messages.sendTest(
      auth,
      parseKind(kind),
      locale,
      content,
      requestMeta(ctx.req),
    );
    return true;
  }
}
