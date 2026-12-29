import { Secret, TOTP } from 'otpauth';

export const TOTP_PERIOD_SECONDS = 30;
/** Accepted steps before and after now, for clocks that differ. */
const WINDOW = 1;
const ISSUER = 'dMb Global';

export function newTotpSecret(): string {
  return new Secret({ size: 20 }).base32;
}

export function totpFor(secret: string, label: string): TOTP {
  return new TOTP({
    issuer: ISSUER,
    label,
    algorithm: 'SHA1',
    digits: 6,
    period: TOTP_PERIOD_SECONDS,
    secret: Secret.fromBase32(secret),
  });
}

/** The time step the code belongs to, or null when it is not a current code. */
export function totpStep(secret: string, code: string, now: Date) {
  if (!/^\d{6}$/.test(code)) return null;
  const delta = totpFor(secret, '').validate({
    token: code,
    timestamp: now.getTime(),
    window: WINDOW,
  });
  return delta === null
    ? null
    : Math.floor(now.getTime() / 1000 / TOTP_PERIOD_SECONDS) + delta;
}
