import { validateEnv } from './env.js';

const BASE = { DATABASE_URL: 'postgres://u:p@localhost:5432/db' };

describe('mail settings', () => {
  it('log messages to the console unless told otherwise', () => {
    const env = validateEnv(BASE);
    expect(env.MAIL_DRIVER).toBe('console');
    expect(env.MAIL_DISPATCH_INTERVAL_MS).toBe(10_000);
  });

  it('need an API key and a sender address for MailerSend', () => {
    expect(() =>
      validateEnv({ ...BASE, NODE_ENV: 'production', MAIL_DRIVER: 'mailersend' }),
    ).toThrow(/MAILERSEND_API_KEY[\s\S]*MAIL_FROM_EMAIL/);
  });

  it('accept a complete MailerSend setup', () => {
    const env = validateEnv({
      ...BASE,
      NODE_ENV: 'production',
      MAIL_DRIVER: 'mailersend',
      MAILERSEND_API_KEY: 'key',
      MAIL_FROM_EMAIL: 'no-reply@example.com',
    });
    expect(env.MAIL_DRIVER).toBe('mailersend');
  });

  it('point smtp at Mailpit by default', () => {
    const env = validateEnv({ ...BASE, MAIL_DRIVER: 'smtp' });
    expect(env.SMTP_HOST).toBe('127.0.0.1');
    expect(env.SMTP_PORT).toBe(1025);
  });

  it('refuse an unknown driver', () => {
    expect(() => validateEnv({ ...BASE, MAIL_DRIVER: 'pigeon' })).toThrow();
  });
});

describe('real e-mail outside production', () => {
  const mailersend = {
    ...BASE,
    MAIL_DRIVER: 'mailersend',
    MAILERSEND_API_KEY: 'key',
    MAIL_FROM_EMAIL: 'no-reply@example.com',
  };

  it.each([undefined, 'development', 'test'])(
    'is refused with NODE_ENV=%s',
    (NODE_ENV) => {
      expect(() => validateEnv({ ...mailersend, NODE_ENV })).toThrow(
        /MAIL_ALLOW_REAL_SEND/,
      );
    },
  );

  it('is refused over smtp to another machine', () => {
    expect(() =>
      validateEnv({ ...BASE, MAIL_DRIVER: 'smtp', SMTP_HOST: 'smtp.example.com' }),
    ).toThrow(/MAIL_ALLOW_REAL_SEND/);
  });

  it.each([
    ['NODE_ENV=production', { NODE_ENV: 'production' }],
    ['on Render, even without NODE_ENV', { RENDER: 'true' }],
    ['with MAIL_ALLOW_REAL_SEND=true', { MAIL_ALLOW_REAL_SEND: 'true' }],
  ])('is allowed %s', (_name, extra) => {
    expect(validateEnv({ ...mailersend, ...extra }).MAIL_DRIVER).toBe(
      'mailersend',
    );
  });

  it('is not switched on by MAIL_ALLOW_REAL_SEND=false', () => {
    expect(() =>
      validateEnv({ ...mailersend, MAIL_ALLOW_REAL_SEND: 'false' }),
    ).toThrow(/MAIL_ALLOW_REAL_SEND/);
  });
});

describe('APP_BASE_URL', () => {
  it('loses a trailing slash, so links have no double slash', () => {
    expect(
      validateEnv({ ...BASE, APP_BASE_URL: 'https://app.example.com/' })
        .APP_BASE_URL,
    ).toBe('https://app.example.com');
  });
});
