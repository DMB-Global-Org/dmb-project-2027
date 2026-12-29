import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().positive().default(8000),
    // Comma-separated list of exact origins allowed by CORS.
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:3000')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      )
      .pipe(z.array(z.url())),
    // Optional regex for dynamic origins, e.g. Vercel preview deployments.
    CORS_ORIGIN_PATTERN: z
      .string()
      .optional()
      .transform((value, ctx) => {
        if (!value) return undefined;
        try {
          return new RegExp(value);
        } catch {
          ctx.addIssue({
            code: 'custom',
            message: 'Invalid regular expression',
          });
          return z.NEVER;
        }
      }),
    DATABASE_URL: z.url(),
    // Public address of the frontend; registration links are built from it.
    APP_BASE_URL: z
      .url()
      .default('http://localhost:3000')
      .transform((value) => value.replace(/\/+$/, '')),
    // Domain passkeys are bound to (decision 126); the host of APP_BASE_URL
    // when unset. Changing it later makes every passkey useless.
    WEBAUTHN_RP_ID: z.string().min(1).optional(),
    // 32 random bytes in base64 that encrypt authenticator secrets (decision
    // 127). Without it production offers no authenticator apps.
    TOTP_ENCRYPTION_KEY: z
      .string()
      .refine((v) => Buffer.from(v, 'base64').length === 32, {
        message: 'TOTP_ENCRYPTION_KEY must be 32 bytes in base64',
      })
      .optional(),
    // How long a login lasts.
    SESSION_TTL_DAYS: z.coerce.number().int().positive().default(14),
    // Number of reverse proxies in front of the app (Render, Vercel). With it
    // set correctly, req.ip is the real client IP (login throttling, audit log).
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
    // Set to "true" by Render in every service it runs.
    RENDER: z.string().optional(),
    // Outgoing e-mail: `console` only logs messages, `smtp` hands them to a
    // local mail catcher (Mailpit), `mailersend` sends them through MailerSend.
    MAIL_DRIVER: z.enum(['console', 'smtp', 'mailersend']).default('console'),
    SMTP_HOST: z.string().min(1).default('127.0.0.1'),
    SMTP_PORT: z.coerce.number().int().positive().default(1025),
    // Outside production, sending to real addresses needs this set to "true".
    MAIL_ALLOW_REAL_SEND: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    MAILERSEND_API_KEY: z.string().min(1).optional(),
    MAIL_FROM_EMAIL: z.email().optional(),
    MAIL_FROM_NAME: z.string().min(1).default('dMb Global Projekt 2027'),
    // How often the outbox is sent; 0 turns the timer off (tests always do).
    MAIL_DISPATCH_INTERVAL_MS: z.coerce.number().int().min(0).default(10_000),
  })
  .superRefine((env, ctx) => {
    const host = new URL(env.APP_BASE_URL).hostname;
    const rpID = env.WEBAUTHN_RP_ID;
    if (rpID && host !== rpID && !host.endsWith(`.${rpID}`)) {
      ctx.addIssue({
        code: 'custom',
        path: ['WEBAUTHN_RP_ID'],
        message: 'WEBAUTHN_RP_ID must be the host of APP_BASE_URL or its parent',
      });
    }
    // A development database holds real addresses (imports, copies of
    // production), so reaching them must be a deliberate choice.
    const production = env.NODE_ENV === 'production' || env.RENDER === 'true';
    if (!production && !env.MAIL_ALLOW_REAL_SEND) {
      if (env.MAIL_DRIVER === 'mailersend') {
        ctx.addIssue({
          code: 'custom',
          path: ['MAIL_DRIVER'],
          message:
            'MAIL_DRIVER=mailersend sends real e-mail and this is not production. ' +
            'Use smtp (Mailpit) or console, or set MAIL_ALLOW_REAL_SEND=true on purpose',
        });
      }
      if (
        env.MAIL_DRIVER === 'smtp' &&
        !['127.0.0.1', 'localhost', '::1'].includes(env.SMTP_HOST)
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['SMTP_HOST'],
          message:
            'SMTP_HOST is not this computer and this is not production. ' +
            'Use 127.0.0.1 (Mailpit), or set MAIL_ALLOW_REAL_SEND=true on purpose',
        });
      }
    }
    if (env.MAIL_DRIVER !== 'mailersend') return;
    for (const key of ['MAILERSEND_API_KEY', 'MAIL_FROM_EMAIL'] as const) {
      if (!env[key]) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required when MAIL_DRIVER=mailersend`,
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
