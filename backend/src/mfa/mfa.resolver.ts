import { Inject } from '@nestjs/common';
import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import { z } from 'zod';
import { AUTH_CONFIG, type AuthConfig } from '../auth/auth.config.js';
import type { AuthContext, GqlContext } from '../auth/auth.types.js';
import { parseCookies, requestMeta } from '../auth/cookies.js';
import { RequireAuth } from '../auth/current-actor.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { SessionCookie } from '../auth/session-cookie.js';
import { Viewer } from '../auth/viewer.model.js';
import { appError } from '../common/graphql-error.js';
import {
  SecondFactorChallenge,
  SecondFactorSettings,
  SignInResult,
} from './mfa.models.js';
import { MfaService } from './mfa.service.js';

const password = z.string().min(1).max(1024);
const email = z.string().trim().min(1).max(320);
const token = z.string().min(1).max(200);
const entry = z.string().trim().min(1).max(64);

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw appError('VALIDATION_FAILED');
  return parsed.data;
}

@Resolver()
export class MfaResolver {
  constructor(
    private readonly mfa: MfaService,
    private readonly cookie: SessionCookie,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  @Public()
  @Mutation(() => SignInResult)
  async signIn(
    @Args('email') emailInput: string,
    @Args('password') passwordInput: string,
    @Context() ctx: GqlContext,
  ): Promise<SignInResult> {
    const result = await this.mfa.signIn(
      parse(email, emailInput),
      parse(password, passwordInput),
      this.deviceToken(ctx),
      requestMeta(ctx.req),
    );
    if ('challenge' in result) {
      return { viewer: null, challenge: result.challenge };
    }
    this.cookie.set(ctx.res, result.token, result.expiresAt);
    return { viewer: Viewer.from(result.auth), challenge: null };
  }

  @Public()
  @Mutation(() => Viewer)
  async verifySecondFactor(
    @Args('token') tokenInput: string,
    @Args('code') code: string,
    @Args('trustDevice') trustDevice: boolean,
    @Context() ctx: GqlContext,
  ): Promise<Viewer> {
    const result = await this.mfa.verifySignIn(
      parse(token, tokenInput),
      parse(entry, code),
      trustDevice,
      requestMeta(ctx.req),
    );
    this.cookie.set(ctx.res, result.token, result.expiresAt);
    if (result.device) {
      this.cookie.setDevice(
        ctx.res,
        result.device.token,
        result.device.expiresAt,
      );
    }
    return Viewer.from(result.auth);
  }

  /** Public: the token of the pending step is the proof, as for the code. */
  @Public()
  @Mutation(() => SecondFactorChallenge)
  resendSecondFactorCode(
    @Args('token') tokenInput: string,
  ): Promise<SecondFactorChallenge> {
    return this.mfa.resend(parse(token, tokenInput));
  }

  @Query(() => SecondFactorSettings)
  secondFactorSettings(
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<SecondFactorSettings> {
    return this.mfa.settings(auth.accountId, this.deviceToken(ctx));
  }

  @Mutation(() => SecondFactorChallenge)
  startEnableSecondFactor(
    @Args('password') passwordInput: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<SecondFactorChallenge> {
    return this.mfa.startChange(
      auth,
      'ENABLE',
      parse(password, passwordInput),
      requestMeta(ctx.req),
    );
  }

  @Mutation(() => [String])
  enableSecondFactor(
    @Args('token') tokenInput: string,
    @Args('code') code: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<string[]> {
    return this.mfa.enable(
      auth,
      parse(token, tokenInput),
      parse(entry, code),
      ctx.sessionToken!,
      requestMeta(ctx.req),
    );
  }

  @Mutation(() => SecondFactorChallenge)
  startSecondFactorChange(
    @Args('password') passwordInput: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<SecondFactorChallenge> {
    return this.mfa.startChange(
      auth,
      'MANAGE',
      parse(password, passwordInput),
      requestMeta(ctx.req),
    );
  }

  @Mutation(() => Boolean)
  async disableSecondFactor(
    @Args('token') tokenInput: string,
    @Args('code') code: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.mfa.disable(
      auth,
      parse(token, tokenInput),
      parse(entry, code),
      requestMeta(ctx.req),
    );
    return true;
  }

  @Mutation(() => [String])
  regenerateRecoveryCodes(
    @Args('token') tokenInput: string,
    @Args('code') code: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<string[]> {
    return this.mfa.regenerateRecoveryCodes(
      auth,
      parse(token, tokenInput),
      parse(entry, code),
      requestMeta(ctx.req),
    );
  }

  @Mutation(() => Boolean)
  async forgetTrustedDevices(
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.mfa.forgetDevices(auth, requestMeta(ctx.req));
    return true;
  }

  private deviceToken(ctx: GqlContext): string | undefined {
    return parseCookies(ctx.req.headers.cookie)[this.config.deviceCookieName];
  }
}
