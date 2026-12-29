import { eq } from 'drizzle-orm';
import type { Database } from '../db/database.tokens.js';
import {
  accounts,
  mfaRecoveryCodes,
  totpSecrets,
  trustedDevices,
  webauthnCredentials,
} from '../db/schema/index.js';
import { checkPasswordStrength, hashPassword } from './password.js';

export type EnsureSuperAdminResult = 'created' | 'exists' | 'password_reset' | 'second_factor_reset';

/**
 * Creates the SuperAdministrator account (it exists from the first start of
 * the app and has no Partner row). Idempotent: running it again changes
 * nothing unless `resetPassword` is set.
 */
export async function ensureSuperAdmin(
  db: Database,
  input: {
    email: string;
    password: string;
    resetPassword?: boolean;
    resetSecondFactor?: boolean;
  },
): Promise<EnsureSuperAdminResult> {
  const email = input.email.trim().toLowerCase();
  if (!email.includes('@')) throw new Error('Invalid e-mail address');
  const problem = checkPasswordStrength(input.password);
  if (problem) throw new Error(`Password rejected: ${problem}`);

  const [existing] = await db
    .select()
    .from(accounts)
    .where(eq(accounts.email, email));

  if (!existing) {
    await db.insert(accounts).values({
      email,
      passwordHash: await hashPassword(input.password),
      isSuperAdmin: true,
    });
    return 'created';
  }
  if (!existing.isSuperAdmin) {
    throw new Error(`${email} already belongs to a Partner account`);
  }
  if (input.resetSecondFactor) {
    await db
      .update(accounts)
      .set({ mfaEnabledAt: null, mfaEmailDisabledAt: null })
      .where(eq(accounts.id, existing.id));
    // Trusted devices and recovery codes of the old setup go with it.
    await db
      .delete(mfaRecoveryCodes)
      .where(eq(mfaRecoveryCodes.accountId, existing.id));
    await db
      .delete(webauthnCredentials)
      .where(eq(webauthnCredentials.accountId, existing.id));
    await db.delete(totpSecrets).where(eq(totpSecrets.accountId, existing.id));
    await db
      .delete(trustedDevices)
      .where(eq(trustedDevices.accountId, existing.id));
    if (!input.resetPassword) return 'second_factor_reset';
  }
  if (!input.resetPassword) return 'exists';

  await db
    .update(accounts)
    .set({ passwordHash: await hashPassword(input.password) })
    .where(eq(accounts.id, existing.id));
  return 'password_reset';
}
