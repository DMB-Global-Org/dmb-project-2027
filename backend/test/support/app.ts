import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  MAIL_TRANSPORT,
  type MailTransport,
} from '../../src/mail/mail.types.js';
import request from 'supertest';
import { OutboxDispatcher } from '../../src/mail/outbox-dispatcher.js';
import { eq } from 'drizzle-orm';
import { hashInvitationToken } from '../../src/invitations/invitation-token.js';
import {
  accountSetupTokens,
  accounts,
  emailVerificationCodes,
} from '../../src/db/schema/index.js';
import { testDatabaseUrl } from './config.js';
import { createTestDb, type TestDb } from './test-db.js';

/** The whole application against the test database. */
export async function createTestApp(
  options: { mailTransport?: MailTransport } = {},
): Promise<INestApplication> {
  process.env.DATABASE_URL = testDatabaseUrl();
  // Passkeys and links in the tests expect this address, whatever `.env` says.
  process.env.APP_BASE_URL = 'http://localhost:3000';
  // Imported late: the module validates the environment when it is loaded.
  const { AppModule } = await import('../../src/app.module.js');
  const builder = Test.createTestingModule({ imports: [AppModule] });
  // Capture outgoing mail instead of logging it.
  if (options.mailTransport) {
    builder.overrideProvider(MAIL_TRANSPORT).useValue(options.mailTransport);
  }
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}

export type Agent = ReturnType<typeof request.agent>;

interface GqlBody {
  data?: Record<string, any> | null;
  errors?: { message: string; extensions?: Record<string, unknown> }[];
}

let verificationDb: TestDb | undefined;

/**
 * Saving a password needs an address verified with a code (decision 116).
 * Most tests are about something else, so `gql` first records a verified code
 * for the address of a `register` or `completeAccountSetup` call (a setup call
 * without an address gets the account's own). A test of the verification itself
 * passes `skipVerification: true` in the variables.
 */
async function verifyBeforeSaving(
  query: string,
  variables: Record<string, any> | undefined,
): Promise<void> {
  if (!variables?.input || variables.skipVerification) return;
  const setup = query.includes('completeAccountSetup(');
  const register = /\bregister\(input/.test(query);
  if (!setup && !register) return;
  const input = variables.input as { token?: string; email?: string };
  if (typeof input.token !== 'string') return;
  verificationDb ??= createTestDb();
  const { db } = verificationDb;
  const tokenHash = hashInvitationToken(input.token);
  if (setup && !input.email) {
    const [row] = await db
      .select({ email: accounts.email })
      .from(accountSetupTokens)
      .innerJoin(accounts, eq(accounts.id, accountSetupTokens.accountId))
      .where(eq(accountSetupTokens.tokenHash, tokenHash));
    if (!row) return;
    input.email = row.email;
  }
  if (typeof input.email !== 'string') return;
  const now = new Date();
  await db.insert(emailVerificationCodes).values({
    purpose: setup ? 'SETUP' : 'REGISTER',
    tokenHash,
    email: input.email.trim().toLowerCase(),
    codeHash: 'test',
    createdAt: now,
    expiresAt: new Date(now.getTime() + 600_000),
    verifiedAt: now,
  });
}

/** Posts a GraphQL operation; returns the parsed body. */
export async function gql(
  client: Agent,
  query: string,
  variables?: object,
): Promise<GqlBody> {
  const vars = variables
    ? (structuredClone(variables) as Record<string, any>)
    : undefined;
  await verifyBeforeSaving(query, vars);
  if (vars) delete vars.skipVerification;
  const res = await client.post('/graphql').send({ query, variables: vars });
  return res.body as GqlBody;
}

/** `extensions` of the first error, e.g. `{ code: 'FORBIDDEN', reason: ... }`. */
export const errorOf = (body: GqlBody) => body.errors?.[0]?.extensions;

/**
 * Runs the outbox until `delivered()` is true. One run takes only a batch of
 * rows, and the shared test database keeps the rows other test files left
 * behind, so a single run may not reach the message a test is waiting for.
 */
export async function dispatchUntil(
  app: INestApplication,
  delivered: () => boolean,
  maxRuns = 200,
): Promise<void> {
  const dispatcher = app.get(OutboxDispatcher);
  for (let run = 0; run < maxRuns && !delivered(); run++) {
    // A second ahead: row timestamps come from the database clock.
    await dispatcher.runOnce(new Date(Date.now() + 1000));
  }
}
