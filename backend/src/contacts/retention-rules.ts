/** Decision 139: how long an entry may stay unconfirmed. */
export const UNCONFIRMED_DAYS = 30;
/** The care Partner is warned this long after the entry was made. */
export const REMIND_AFTER_DAYS = 23;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Entries made before this are removed. */
export const removalCutoff = (now: Date) =>
  new Date(now.getTime() - UNCONFIRMED_DAYS * DAY_MS);

/**
 * Days left before an unconfirmed entry is removed, or null while there is
 * nothing to warn about.
 */
export function deletionInDays(
  entry: {
    createdAt: Date;
    confirmedAt: Date | null;
    accountId: string | null;
    anonymizedAt: Date | null;
  },
  now = new Date(),
): number | null {
  if (entry.confirmedAt || entry.accountId || entry.anonymizedAt) return null;
  const age = (now.getTime() - entry.createdAt.getTime()) / DAY_MS;
  if (age < REMIND_AFTER_DAYS) return null;
  return Math.max(0, Math.ceil(UNCONFIRMED_DAYS - age));
}
