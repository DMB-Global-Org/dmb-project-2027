import { Args, Context, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { checkPasswordStrength } from '../auth/password.js';
import type { AuthContext, GqlContext } from '../auth/auth.types.js';
import { requestMeta } from '../auth/cookies.js';
import { RequireAuth } from '../auth/current-actor.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { SessionCookie } from '../auth/session-cookie.js';
import { Viewer } from '../auth/viewer.model.js';
import { email as emailSchema, parseId } from '../common/field-schemas.js';
import { appError } from '../common/graphql-error.js';
import {
  ConfirmEmailCodeInput,
  EmailCodeSent,
  SendEmailCodeInput,
} from '../email-verification/email-verification.models.js';
import { AccountSetupService } from './account-setup.service.js';
import {
  AccountSetupPreview,
  CompleteAccountSetupInput,
  ImportWaitingEntry,
  StructureImport,
  WaitingInvitation,
} from './import.models.js';
import { ImportService } from './import.service.js';
import { WaitingService } from './waiting.service.js';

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

function parseCode(value: string): string {
  const code = value.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) {
    throw appError('VALIDATION_FAILED', {
      field: 'code',
      reason: 'invalid_code',
    });
  }
  return code;
}

@Resolver()
export class ImportResolver {
  constructor(
    private readonly imports: ImportService,
    private readonly setup: AccountSetupService,
    private readonly waiting: WaitingService,
    private readonly cookie: SessionCookie,
  ) {}

  /** What importing the export would do; saves nothing (decision 96). */
  @Query(() => StructureImport)
  async previewStructureImport(
    @Args('csv') csv: string,
    @Args('anchorId', { type: () => ID }) anchorId: string,
    @RequireAuth() auth: AuthContext,
  ): Promise<StructureImport> {
    return StructureImport.from(
      await this.imports.preview(auth, csv, parseId(anchorId)),
    );
  }

  /** Creates the accounts of the export, without passwords (decision 96). */
  @Mutation(() => StructureImport)
  async runStructureImport(
    @Args('csv') csv: string,
    @Args('anchorId', { type: () => ID }) anchorId: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<StructureImport> {
    const result = await this.imports.run(
      auth,
      csv,
      parseId(anchorId),
      requestMeta(ctx.req),
    );
    return StructureImport.from(result, result.created);
  }

  /** People of earlier imports waiting for an invitation (decision 101). */
  @Query(() => [ImportWaitingEntry])
  async importWaiting(
    @RequireAuth() auth: AuthContext,
  ): Promise<ImportWaitingEntry[]> {
    return (await this.waiting.list(auth)).map((row) =>
      ImportWaitingEntry.from(row),
    );
  }

  /** The registration link of a waiting person; shown only once. */
  @Mutation(() => WaitingInvitation)
  inviteWaiting(
    @Args('id', { type: () => ID }) id: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<WaitingInvitation> {
    return this.waiting.invite(auth, parseId(id), requestMeta(ctx.req));
  }

  /** Creates the account of a waiting person with the e-mail typed in (decision 107); returns its id. */
  @Mutation(() => ID)
  setWaitingEmail(
    @Args('id', { type: () => ID }) id: string,
    @Args('email') email: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<string> {
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      throw appError('VALIDATION_FAILED', {
        field: 'email',
        reason: 'invalid_email',
      });
    }
    return this.waiting.setEmail(
      auth,
      parseId(id),
      parsed.data,
      requestMeta(ctx.req),
    );
  }

  /** Removes a person from the waiting room. */
  @Mutation(() => Boolean)
  discardWaiting(
    @Args('id', { type: () => ID }) id: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    return this.waiting.discard(auth, parseId(id), requestMeta(ctx.req));
  }

  /** What the page to set a password shows; null for a link that cannot be used. */
  @Public()
  @Query(() => AccountSetupPreview, { nullable: true })
  accountSetup(
    @Args('token') token: string,
  ): Promise<AccountSetupPreview | null> {
    if (token.length > 200) return Promise.resolve(null);
    return this.setup.preview(token);
  }

  /** Sends a six-digit code to the address typed on the setup page (decision 116). */
  @Public()
  @Mutation(() => EmailCodeSent)
  async sendSetupEmailCode(
    @Args('input') input: SendEmailCodeInput,
  ): Promise<EmailCodeSent> {
    if (input.token.length > 200) throw appError('SETUP_LINK_INVALID');
    return this.setup.sendEmailCode(input.token, parseEmail(input.email));
  }

  /** Checks the code; a right one marks the address verified for this link. */
  @Public()
  @Mutation(() => Boolean)
  async confirmSetupEmailCode(
    @Args('input') input: ConfirmEmailCodeInput,
  ): Promise<boolean> {
    if (input.token.length > 200) throw appError('SETUP_LINK_INVALID');
    await this.setup.confirmEmailCode(
      input.token,
      parseEmail(input.email),
      parseCode(input.code),
    );
    return true;
  }

  /** Sets the password of an imported account and logs the holder in. */
  @Public()
  @Mutation(() => Viewer)
  async completeAccountSetup(
    @Args('input') input: CompleteAccountSetupInput,
    @Context() ctx: GqlContext,
  ): Promise<Viewer> {
    if (input.token.length > 200) throw appError('SETUP_LINK_INVALID');
    if (input.password !== input.passwordConfirmation) {
      throw appError('VALIDATION_FAILED', {
        field: 'passwordConfirmation',
        reason: 'mismatch',
      });
    }
    const weakness = checkPasswordStrength(input.password);
    if (weakness) {
      throw appError('VALIDATION_FAILED', {
        field: 'password',
        reason: weakness,
      });
    }
    const result = await this.setup.complete(
      input.token,
      parseEmail(input.email),
      input.password,
      requestMeta(ctx.req),
    );
    this.cookie.set(ctx.res, result.token, result.expiresAt);
    return Viewer.from(result.auth);
  }
}
