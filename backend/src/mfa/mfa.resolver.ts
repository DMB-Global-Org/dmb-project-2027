import { Inject } from '@nestjs/common';
import { Args, Context, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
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
  PasskeyProofInput,
  PasskeyRequest,
  SecondFactorChallenge,
  SecondFactorSettings,
  SignInResult,
  TotpSetup,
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

const passkeyName = z.string().trim().min(1).max(60);
const passkeyProof = z.object({ token, response: z.string().max(20_000) });

const appCode = z.string().regex(/^\d{6}$/);

/** Exactly one of a code, a passkey and a code of the app. */
function secondFactor(
  code?: string | null,
  passkey?: PasskeyProofInput | null,
  totp?: string | null,
) {
  const given = [code, passkey, totp].filter((value) => value != null);
  if (given.length !== 1) throw appError('VALIDATION_FAILED');
  if (code != null) return parse(entry, code);
  if (totp != null) return { totp: parse(appCode, totp) };
  return parse(passkeyProof, passkey);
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
    @Args('code', { type: () => String, nullable: true }) code: string | null,
    @Args('trustDevice') trustDevice: boolean,
    @Context() ctx: GqlContext,
    @Args('passkey', { type: () => PasskeyProofInput, nullable: true })
    passkey?: PasskeyProofInput | null,
    @Args('totp', { type: () => String, nullable: true }) totp?: string | null,
  ): Promise<Viewer> {
    const result = await this.mfa.verifySignIn(
      parse(token, tokenInput),
      secondFactor(code, passkey, totp),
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
    @Args('code', { type: () => String, nullable: true }) code: string | null,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
    @Args('passkey', { type: () => PasskeyProofInput, nullable: true })
    passkey?: PasskeyProofInput | null,
    @Args('totp', { type: () => String, nullable: true }) totp?: string | null,
  ): Promise<boolean> {
    await this.mfa.disable(
      auth,
      parse(token, tokenInput),
      secondFactor(code, passkey, totp),
      requestMeta(ctx.req),
    );
    return true;
  }

  @Mutation(() => [String])
  regenerateRecoveryCodes(
    @Args('token') tokenInput: string,
    @Args('code', { type: () => String, nullable: true }) code: string | null,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
    @Args('passkey', { type: () => PasskeyProofInput, nullable: true })
    passkey?: PasskeyProofInput | null,
    @Args('totp', { type: () => String, nullable: true }) totp?: string | null,
  ): Promise<string[]> {
    return this.mfa.regenerateRecoveryCodes(
      auth,
      parse(token, tokenInput),
      secondFactor(code, passkey, totp),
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

  @Mutation(() => Boolean)
  async forgetTrustedDevice(
    @Args('id', { type: () => ID }) id: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.mfa.forgetDevice(auth, parse(z.uuid(), id), requestMeta(ctx.req));
    return true;
  }

  /** Public: the token of the pending step is the proof, as for the code. */
  @Public()
  @Mutation(() => PasskeyRequest)
  secondFactorPasskeyOptions(
    @Args('token') tokenInput: string,
  ): Promise<PasskeyRequest> {
    return this.mfa.passkeyStep(parse(token, tokenInput));
  }

  @Public()
  @Mutation(() => PasskeyRequest)
  startPasskeyLogin(@Context() ctx: GqlContext): Promise<PasskeyRequest> {
    return this.mfa.startPasskeyLogin(requestMeta(ctx.req));
  }

  @Public()
  @Mutation(() => Viewer)
  async finishPasskeyLogin(
    @Args('passkey') passkey: PasskeyProofInput,
    @Context() ctx: GqlContext,
  ): Promise<Viewer> {
    const result = await this.mfa.finishPasskeyLogin(
      parse(passkeyProof, passkey),
      requestMeta(ctx.req),
    );
    this.cookie.set(ctx.res, result.token, result.expiresAt);
    return Viewer.from(result.auth);
  }

  @Mutation(() => PasskeyRequest)
  startPasskeyRegistration(
    @Args('token') tokenInput: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
    @Args('code', { type: () => String, nullable: true }) code?: string | null,
    @Args('passkey', { type: () => PasskeyProofInput, nullable: true })
    passkey?: PasskeyProofInput | null,
    @Args('totp', { type: () => String, nullable: true }) totp?: string | null,
  ): Promise<PasskeyRequest> {
    return this.mfa.startPasskeyRegistration(
      auth,
      parse(token, tokenInput),
      secondFactor(code, passkey, totp),
      requestMeta(ctx.req),
    );
  }

  @Mutation(() => Boolean)
  async addPasskey(
    @Args('passkey') passkey: PasskeyProofInput,
    @Args('name') name: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.mfa.addPasskey(
      auth,
      parse(passkeyProof, passkey),
      parse(passkeyName, name),
      requestMeta(ctx.req),
    );
    return true;
  }

  @Mutation(() => Boolean)
  async removePasskey(
    @Args('token') tokenInput: string,
    @Args('id', { type: () => ID }) id: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
    @Args('code', { type: () => String, nullable: true }) code?: string | null,
    @Args('passkey', { type: () => PasskeyProofInput, nullable: true })
    passkey?: PasskeyProofInput | null,
    @Args('totp', { type: () => String, nullable: true }) totp?: string | null,
  ): Promise<boolean> {
    await this.mfa.removePasskey(
      auth,
      parse(token, tokenInput),
      secondFactor(code, passkey, totp),
      parse(z.uuid(), id),
      requestMeta(ctx.req),
    );
    return true;
  }

  @Mutation(() => Boolean)
  async setSecondFactorEmailCode(
    @Args('token') tokenInput: string,
    @Args('enabled') enabled: boolean,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
    @Args('code', { type: () => String, nullable: true }) code?: string | null,
    @Args('passkey', { type: () => PasskeyProofInput, nullable: true })
    passkey?: PasskeyProofInput | null,
    @Args('totp', { type: () => String, nullable: true }) totp?: string | null,
  ): Promise<boolean> {
    await this.mfa.setEmailCode(
      auth,
      parse(token, tokenInput),
      secondFactor(code, passkey, totp),
      enabled,
      requestMeta(ctx.req),
    );
    return true;
  }

  @Mutation(() => TotpSetup)
  startTotpSetup(
    @Args('token') tokenInput: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
    @Args('code', { type: () => String, nullable: true }) code?: string | null,
    @Args('passkey', { type: () => PasskeyProofInput, nullable: true })
    passkey?: PasskeyProofInput | null,
    @Args('totp', { type: () => String, nullable: true }) totp?: string | null,
  ): Promise<TotpSetup> {
    return this.mfa.startTotpSetup(
      auth,
      parse(token, tokenInput),
      secondFactor(code, passkey, totp),
      requestMeta(ctx.req),
    );
  }

  @Mutation(() => Boolean)
  async confirmTotp(
    @Args('code') code: string,
    @Args('name') name: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.mfa.confirmTotp(
      auth,
      parse(appCode, code),
      parse(passkeyName, name),
      requestMeta(ctx.req),
    );
    return true;
  }

  @Mutation(() => Boolean)
  async removeTotp(
    @Args('token') tokenInput: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
    @Args('code', { type: () => String, nullable: true }) code?: string | null,
    @Args('passkey', { type: () => PasskeyProofInput, nullable: true })
    passkey?: PasskeyProofInput | null,
    @Args('totp', { type: () => String, nullable: true }) totp?: string | null,
  ): Promise<boolean> {
    await this.mfa.removeTotp(
      auth,
      parse(token, tokenInput),
      secondFactor(code, passkey, totp),
      requestMeta(ctx.req),
    );
    return true;
  }

  private deviceToken(ctx: GqlContext): string | undefined {
    return parseCookies(ctx.req.headers.cookie)[this.config.deviceCookieName];
  }
}
