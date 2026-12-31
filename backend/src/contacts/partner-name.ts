import { eq, inArray } from 'drizzle-orm';
import type { Database } from '../db/database.tokens.js';
import { orgTables } from '../db/org/org-tables.js';
import { accounts } from '../db/schema/index.js';
import type { Tx } from '../db/tx-runner.js';

/** Names (e-mail when there is none yet) by account. */
export async function partnerNames(
  executor: Database | Tx,
  ids: (string | null)[],
): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter((id) => id !== null))];
  const map = new Map<string, string>();
  if (wanted.length === 0) return map;
  const found = await executor
    .select()
    .from(accounts)
    .where(inArray(accounts.id, wanted));
  for (const account of found) {
    map.set(account.id, account.email);
    if (!account.orgSchema) continue;
    const { partners } = orgTables(account.orgSchema);
    const [partner] = await executor
      .select({ firstName: partners.firstName, lastName: partners.lastName })
      .from(partners)
      .where(eq(partners.accountId, account.id));
    const name = [partner?.firstName, partner?.lastName]
      .filter(Boolean)
      .join(' ');
    if (name) map.set(account.id, name);
  }
  return map;
}

/** One name, for a page anybody can open: never an e-mail address. */
export async function partnerName(
  executor: Database | Tx,
  id: string,
): Promise<string> {
  const name = (await partnerNames(executor, [id])).get(id) ?? '';
  return name.includes('@') ? '' : name;
}
