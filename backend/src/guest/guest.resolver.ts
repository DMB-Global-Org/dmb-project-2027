import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import type {
  AuthContext,
  GqlContext,
  GuestSession,
} from '../auth/auth.types.js';
import { requestMeta } from '../auth/cookies.js';
import { RequireAuth } from '../auth/current-actor.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { SessionCookie } from '../auth/session-cookie.js';
import { firstInvalidField } from '../common/field-schemas.js';
import { appError } from '../common/graphql-error.js';
import { guestFormSchema } from '../contacts/contact-form.schemas.js';
import { ContactFormService } from '../contacts/contact-form.service.js';
import { PasskeyProofInput, PasskeyRequest } from '../mfa/mfa.models.js';
import { GuestFormInput, GuestMode } from './guest.models.js';
import { GuestService } from './guest.service.js';

/**
 * A locked session counts as nobody's (AuthGuard), so everything meant for it
 * is public and asks for `ctx.guest` itself.
 */
@Resolver()
export class GuestResolver {
  constructor(
    private readonly guests: GuestService,
    private readonly form: ContactFormService,
    private readonly cookie: SessionCookie,
  ) {}

  @Mutation(() => Boolean)
  async startGuestMode(
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.guests.start(auth, ctx.sessionToken!, requestMeta(ctx.req));
    return true;
  }

  /** Lets the frontend keep every page closed while the session is locked. */
  @Public()
  @Query(() => Boolean)
  guestLocked(@Context() ctx: GqlContext): boolean {
    return Boolean(ctx.guest);
  }

  @Public()
  @Query(() => GuestMode, { nullable: true })
  guestMode(@Context() ctx: GqlContext): Promise<GuestMode> | null {
    return ctx.guest ? this.guests.view(ctx.guest) : null;
  }

  @Public()
  @Mutation(() => Boolean)
  async submitGuestForm(
    @Args('input') input: GuestFormInput,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    const guest = this.locked(ctx);
    const parsed = guestFormSchema.safeParse(input);
    if (!parsed.success) {
      throw appError('VALIDATION_FAILED', {
        field: firstInvalidField(parsed.error),
      });
    }
    await this.form.submitAsGuest(
      guest.auth.accountId,
      parsed.data,
      requestMeta(ctx.req),
    );
    return true;
  }

  @Public()
  @Mutation(() => PasskeyRequest)
  startGuestPasskeyUnlock(@Context() ctx: GqlContext): Promise<PasskeyRequest> {
    this.locked(ctx);
    return this.guests.passkeyOptions();
  }

  @Public()
  @Mutation(() => Boolean)
  async unlockGuestMode(
    @Context() ctx: GqlContext,
    @Args('password', { type: () => String, nullable: true })
    password?: string | null,
    @Args('passkey', { type: () => PasskeyProofInput, nullable: true })
    passkey?: PasskeyProofInput | null,
  ): Promise<boolean> {
    const guest = this.locked(ctx);
    if (passkey) {
      if (passkey.response.length > 20_000) throw appError('PASSKEY_FAILED');
      await this.guests.unlock(guest, { passkey }, requestMeta(ctx.req));
    } else {
      if (!password || password.length > 1024) {
        throw appError('INVALID_CREDENTIALS');
      }
      await this.guests.unlock(guest, { password }, requestMeta(ctx.req));
    }
    return true;
  }

  @Public()
  @Mutation(() => Boolean)
  async endGuestSession(@Context() ctx: GqlContext): Promise<boolean> {
    await this.guests.end(this.locked(ctx));
    this.cookie.clear(ctx.res);
    return true;
  }

  private locked(ctx: GqlContext): GuestSession {
    if (!ctx.guest) throw appError('UNAUTHENTICATED');
    return ctx.guest;
  }
}
