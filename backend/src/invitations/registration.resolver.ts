import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import { checkPasswordStrength } from '../auth/password.js';
import type { GqlContext } from '../auth/auth.types.js';
import { requestMeta } from '../auth/cookies.js';
import { Public } from '../auth/public.decorator.js';
import { SessionCookie } from '../auth/session-cookie.js';
import { Viewer } from '../auth/viewer.model.js';
import {
  ConfirmEmailCodeInput,
  EmailCodeSent,
  SendEmailCodeInput,
} from '../email-verification/email-verification.models.js';
import { email as emailSchema } from '../common/field-schemas.js';
import { appError } from '../common/graphql-error.js';
import { RegisterInput } from './invitation.models.js';
import { firstInvalidField, registerSchema } from './invitation.schemas.js';
import { RegistrationService } from './registration.service.js';

function parseEmail(value: string): string {
  const parsed = emailSchema.safeParse(value);
  if (!parsed.success) {
    throw appError('VALIDATION_FAILED', {
      field: 'email',
      reason: 'invalid_email',
    });
  }
  return parsed.data;
}

@Resolver(() => Viewer)
export class RegistrationResolver {
  constructor(
    private readonly registration: RegistrationService,
    private readonly cookie: SessionCookie,
  ) {}

  /** Sends a six-digit code to the address typed in the form (decision 116). */
  @Public()
  @Mutation(() => EmailCodeSent)
  async sendRegistrationEmailCode(
    @Args('input') input: SendEmailCodeInput,
  ): Promise<EmailCodeSent> {
    if (input.token.length > 200) throw appError('INVITATION_INVALID');
    return this.registration.sendEmailCode(
      input.token,
      parseEmail(input.email),
    );
  }

  /** Checks the code; a right one marks the address verified for this link. */
  @Public()
  @Mutation(() => Boolean)
  async confirmRegistrationEmailCode(
    @Args('input') input: ConfirmEmailCodeInput,
  ): Promise<boolean> {
    if (input.token.length > 200) throw appError('INVITATION_INVALID');
    const code = input.code.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(code)) {
      throw appError('VALIDATION_FAILED', {
        field: 'code',
        reason: 'invalid_code',
      });
    }
    await this.registration.confirmEmailCode(
      input.token,
      parseEmail(input.email),
      code,
    );
    return true;
  }

  /** Saves the account behind a registration link and logs it in. */
  @Public()
  @Mutation(() => Viewer)
  async register(
    @Args('input') input: RegisterInput,
    @Context() ctx: GqlContext,
  ): Promise<Viewer> {
    const parsed = registerSchema.safeParse(input);
    if (!parsed.success) {
      throw appError('VALIDATION_FAILED', {
        field: firstInvalidField(parsed.error),
      });
    }
    const { token, password, ...form } = parsed.data;
    const weakness = checkPasswordStrength(password);
    if (weakness) {
      throw appError('VALIDATION_FAILED', {
        field: 'password',
        reason: weakness,
      });
    }

    const result = await this.registration.register(
      token,
      {
        email: form.email,
        password,
        country: form.country,
        partnerNumber: form.partnerNumber,
      },
      requestMeta(ctx.req),
    );
    this.cookie.set(ctx.res, result.token, result.expiresAt);
    return Viewer.from(result.auth);
  }
}
