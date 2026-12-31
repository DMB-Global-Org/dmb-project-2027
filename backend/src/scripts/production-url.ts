import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { productionDumpUrl } from './local.lib.js';

/** The production database, only ever from its own file; a local address is refused. */
export function readProductionUrl(): string {
  const file = fileURLToPath(
    new URL('../../.env.production.local', import.meta.url),
  );
  return productionDumpUrl(readFileSync(file, 'utf8'));
}
