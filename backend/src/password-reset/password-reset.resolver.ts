import {
  Args,
  Context,
  Field,
  GraphQLISODateTime,
  Mutation,
  ObjectType,
  Query,
  Resolver,
} from '@nestjs/graphql';
import { z } from 'zod';
import type { GqlContext } from '../auth/auth.types.js';
import { requestMeta } from '../auth/cookies.js';
import { checkPasswordStrength } from '../auth/password.js';
import { Public } from '../auth/public.decorator.js';
import { appError } from '../common/graphql-error.js';
import { PasswordResetService } from './password-reset.service.js';

const email = z.string().trim().min(3).max(320).includes('@');

@ObjectType()
export class PasswordResetPreview {
  @Field()
  email!: string;

  @Field(() => GraphQLISODateTime)
  expiresAt!: Date;
}

/** All public: the person has no password to sign in with. */
@Resolver()
export class PasswordResetResolver {
  constructor(private readonly reset: PasswordResetService) {}

  /** Always true: the answer does not say whether the address has an account. */
  @Public()
  @Mutation(() => Boolean)
  async requestPasswordReset(
    @Args('email') input: string,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    const parsed = email.safeParse(input);
    if (!parsed.success) {
      throw appError('VALIDATION_FAILED', { field: 'email' });
    }
    await this.reset.request(parsed.data, requestMeta(ctx.req));
    return true;
  }

  @Public()
  @Query(() => PasswordResetPreview, { nullable: true })
  async passwordReset(
    @Args('token') token: string,
  ): Promise<PasswordResetPreview | null> {
    return token.length > 200 ? null : this.reset.preview(token);
  }

  @Public()
  @Mutation(() => Boolean)
  async resetPassword(
    @Args('token') token: string,
    @Args('password') password: string,
    @Args('passwordConfirmation') passwordConfirmation: string,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    if (token.length > 200) throw appError('PASSWORD_RESET_INVALID');
    if (password !== passwordConfirmation) {
      throw appError('VALIDATION_FAILED', {
        field: 'passwordConfirmation',
        reason: 'mismatch',
      });
    }
    const weakness = checkPasswordStrength(password);
    if (weakness) {
      throw appError('VALIDATION_FAILED', {
        field: 'password',
        reason: weakness,
      });
    }
    await this.reset.complete(token, password, requestMeta(ctx.req));
    return true;
  }
}
