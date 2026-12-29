import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type {
  InviteRecommenderFacts,
  NewRecommenderFacts,
  TargetFacts,
} from '../authz/types.js';
import type { AuthContext } from '../auth/auth.types.js';
import { DB, type Database } from '../db/database.tokens.js';
import { assertOrgSchemaName, orgTables } from '../db/org/org-tables.js';
import { accounts, orgSchemas } from '../db/schema/index.js';
import type { Tx } from '../db/tx-runner.js';

export type PartnerRow = ReturnType<
  typeof orgTables
>['partners']['$inferSelect'];

/** A target of an administrative action, with the facts the engine needs. */
export interface LoadedTarget {
  facts: TargetFacts;
  orgSchema: string;
  partner: PartnerRow;
}

/** One member of a downline, in tree order. */
export interface DownlineEntry {
  accountId: string;
  depth: number;
}

/**
 * Computes the facts the permission engine needs (see authz/types.ts) from the
 * sponsor tree of an organization schema. The engine itself never touches the
 * database.
 */
@Injectable()
export class RelationLoader {
  constructor(@Inject(DB) private readonly db: Database) {}

  /**
   * Is `ancestorId` the same account as `descendantId`, or somewhere above it
   * in the sponsor chain of `orgSchema`? Walks up from the descendant; UNION
   * (not UNION ALL) keeps a corrupted, cyclic chain from looping forever.
   */
  async isSelfOrAncestor(
    orgSchema: string,
    ancestorId: string,
    descendantId: string,
    executor: Database | Tx = this.db,
  ): Promise<boolean> {
    if (ancestorId === descendantId) return true;
    assertOrgSchemaName(orgSchema);
    const partners = sql`${sql.identifier(orgSchema)}.${sql.identifier('partners')}`;
    const rows = await executor.execute(sql`
      with recursive chain(account_id, recommender_id) as (
        select account_id, recommender_id from ${partners}
          where account_id = ${descendantId}
        union
        select p.account_id, p.recommender_id from ${partners} p
          join chain c on p.account_id = c.recommender_id
      )
      select 1 from chain where account_id = ${ancestorId} limit 1
    `);
    return rows.length > 0;
  }

  /**
   * Which of `descendantIds` are `ancestorId` itself or somewhere below it in
   * the sponsor tree of `orgSchema`? One query for the whole list, instead of
   * one `isSelfOrAncestor` per account. Same meaning as `isSelfOrAncestor`
   * (removed accounts count); UNION keeps a cyclic chain from looping.
   */
  async selfOrDescendantsAmong(
    orgSchema: string,
    ancestorId: string,
    descendantIds: string[],
    executor: Database | Tx = this.db,
  ): Promise<Set<string>> {
    const found = new Set<string>();
    const wanted = [...new Set(descendantIds)];
    if (wanted.includes(ancestorId)) found.add(ancestorId);
    const others = wanted.filter((id) => id !== ancestorId);
    if (others.length === 0) return found;
    assertOrgSchemaName(orgSchema);
    const partners = sql`${sql.identifier(orgSchema)}.${sql.identifier('partners')}`;
    const rows = await executor.execute<{ account_id: string }>(sql`
      with recursive tree(account_id) as (
        select account_id from ${partners} where account_id = ${ancestorId}
        union
        select p.account_id from ${partners} p
          join tree t on p.recommender_id = t.account_id
      )
      select account_id from tree where account_id in (${sql.join(
        others.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})
    `);
    for (const row of rows) found.add(row.account_id);
    return found;
  }

  /**
   * Facts about the sponsor named in an invitation, plus the organization they
   * belong to. Null when the account is unknown, a SuperAdministrator or has no
   * Partner row: such an account cannot be a sponsor.
   */
  async inviteRecommenderFacts(
    actor: AuthContext,
    recommenderId: string,
    executor: Database | Tx = this.db,
  ): Promise<{ facts: InviteRecommenderFacts; orgSchema: string } | null> {
    const [account] = await executor
      .select({ orgSchema: accounts.orgSchema })
      .from(accounts)
      .where(eq(accounts.id, recommenderId));
    if (!account?.orgSchema) return null;

    const { partners } = orgTables(account.orgSchema);
    const [partner] = await executor
      .select({ state: partners.state, removedAt: partners.removedAt })
      .from(partners)
      .where(eq(partners.accountId, recommenderId));
    if (!partner) return null;

    const actorIsAncestorOrSelf =
      actor.orgSchema === account.orgSchema &&
      (await this.isSelfOrAncestor(
        account.orgSchema,
        actor.accountId,
        recommenderId,
        executor,
      ));

    return {
      orgSchema: account.orgSchema,
      facts: {
        actorIsAncestorOrSelf,
        state: partner.state,
        removed: partner.removedAt !== null,
      },
    };
  }

  /**
   * The account an action is aimed at, with its facts relative to the actor.
   * Null when it does not exist or is not a Partner (a SuperAdministrator
   * cannot be a target). Pass `lock` inside a transaction to hold the Partner
   * row until it ends, so two simultaneous changes are serialized and the
   * decision is made on the state that will actually be changed.
   */
  async targetFacts(
    actor: AuthContext,
    targetAccountId: string,
    executor: Database | Tx = this.db,
    options: { lock?: boolean } = {},
  ): Promise<LoadedTarget | null> {
    const [account] = await executor
      .select({
        orgSchema: accounts.orgSchema,
        awaitingSetup: sql<boolean>`${accounts.passwordHash} is null`,
        secondFactorEnabled: sql<boolean>`${accounts.mfaEnabledAt} is not null`,
      })
      .from(accounts)
      .where(eq(accounts.id, targetAccountId));
    if (!account?.orgSchema) return null;

    const { partners } = orgTables(account.orgSchema);
    const query = executor
      .select()
      .from(partners)
      .where(eq(partners.accountId, targetAccountId));
    const [partner] = await (options.lock ? query.for('update') : query);
    if (!partner) return null;

    const [registry] = await executor
      .select({ rootAccountId: orgSchemas.rootAccountId })
      .from(orgSchemas)
      .where(eq(orgSchemas.name, account.orgSchema));

    const isOrgRoot = registry?.rootAccountId === targetAccountId;
    const isSelf = actor.accountId === targetAccountId;
    const sameOrg = actor.orgSchema === account.orgSchema;
    const actorIsAncestor =
      !isSelf &&
      sameOrg &&
      (await this.isSelfOrAncestor(
        account.orgSchema,
        actor.accountId,
        targetAccountId,
        executor,
      ));

    return {
      orgSchema: account.orgSchema,
      partner,
      facts: {
        role: partner.role,
        isAdministrator: partner.isAdministrator,
        state: partner.state,
        removed: partner.removedAt !== null,
        isSelf,
        sameOrg,
        actorIsAncestor,
        isOrgRoot,
        actorIsAboveOrg: isOrgRoot
          ? await this.actorIsAboveOrg(actor, account.orgSchema, executor)
          : false,
        profileCompleted: partner.profileCompletedAt !== null,
        awaitingSetup: account.awaitingSetup,
        secondFactorEnabled: account.secondFactorEnabled,
      },
    };
  }

  /**
   * `rootId` and everybody below it (removed accounts are left out) in the sponsor tree of `orgSchema`, parents
   * before children, siblings by registration time. A visited-ids guard keeps
   * a corrupted, cyclic chain from looping forever.
   */
  async downline(
    orgSchema: string,
    rootId: string,
    executor: Database | Tx = this.db,
  ): Promise<DownlineEntry[]> {
    assertOrgSchemaName(orgSchema);
    const partners = sql`${sql.identifier(orgSchema)}.${sql.identifier('partners')}`;
    // The sort key of one row: when it was created, then its id. The id is
    // part of every level of the path, because the accounts of one import
    // share created_at and tied siblings would mix their subtrees.
    const key = (row: string) =>
      sql.raw(
        `to_char(${row}created_at at time zone 'UTC', 'YYYYMMDDHH24MISSUS') || ${row}account_id::text`,
      );
    const rows = await executor.execute<{ account_id: string; depth: number }>(
      sql`
      with recursive tree(account_id, depth, ids, path) as (
        select account_id, 0, array[account_id], array[${key('')}]
          from ${partners} where account_id = ${rootId} and removed_at is null
        union all
        select p.account_id, t.depth + 1, t.ids || p.account_id, t.path || (${key('p.')})
          from ${partners} p
          join tree t on p.recommender_id = t.account_id
          where p.account_id <> all(t.ids) and p.removed_at is null
      )
      select account_id, depth from tree order by path collate "C"
    `,
    );
    return rows.map((row) => ({
      accountId: row.account_id,
      depth: Number(row.depth),
    }));
  }

  /**
   * Facts about the sponsor a person would be moved under, relative to the
   * actor and to the person. Null when the account is unknown, a
   * SuperAdministrator or has no Partner row.
   */
  async newRecommenderFacts(
    actor: AuthContext,
    target: LoadedTarget,
    newRecommenderId: string,
    executor: Database | Tx = this.db,
  ): Promise<NewRecommenderFacts | null> {
    const [account] = await executor
      .select({ orgSchema: accounts.orgSchema })
      .from(accounts)
      .where(eq(accounts.id, newRecommenderId));
    if (!account?.orgSchema) return null;

    const { partners } = orgTables(account.orgSchema);
    const [partner] = await executor
      .select({ state: partners.state, removedAt: partners.removedAt })
      .from(partners)
      .where(eq(partners.accountId, newRecommenderId));
    if (!partner) return null;

    const sameOrgAsTarget = account.orgSchema === target.orgSchema;
    const actorIsAncestorOrSelf =
      actor.orgSchema === account.orgSchema &&
      (await this.isSelfOrAncestor(
        account.orgSchema,
        actor.accountId,
        newRecommenderId,
        executor,
      ));
    // Only meaningful inside the organization of the person being moved.
    const isTargetOrInTargetSubtree =
      sameOrgAsTarget &&
      (await this.isSelfOrAncestor(
        target.orgSchema,
        target.partner.accountId,
        newRecommenderId,
        executor,
      ));

    return {
      actorIsAncestorOrSelf,
      state: partner.state,
      removed: partner.removedAt !== null,
      sameOrgAsTarget,
      isTargetOrInTargetSubtree,
    };
  }

  /**
   * Serializes the changes of one organization's tree (moves and removals):
   * the lock is held until the transaction ends, so two concurrent moves cannot
   * each look fine on their own and still close a cycle together.
   */
  async lockOrg(executor: Tx, orgSchema: string): Promise<void> {
    assertOrgSchemaName(orgSchema);
    await executor.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${orgSchema}, 0))`,
    );
  }

  /**
   * Does the actor stand in the line above an organization that was detached
   * by a promotion (decision 87)? The root of such an organization leaves a
   * marker row in the organization it came from; the actor is above it when
   * they are a strict ancestor of that marker. Organizations detached from a
   * detached one are followed up the registry, so a Platinum's Platinum counts.
   */
  async actorIsAboveOrg(
    actor: AuthContext,
    orgSchema: string,
    executor: Database | Tx = this.db,
  ): Promise<boolean> {
    if (!actor.orgSchema) return false;
    let current = orgSchema;
    // The registry chain is finite; the bound only guards against corrupt data.
    for (let level = 0; level < 32; level++) {
      const [org] = await executor
        .select({
          sourceSchema: orgSchemas.sourceSchema,
          rootAccountId: orgSchemas.rootAccountId,
        })
        .from(orgSchemas)
        .where(eq(orgSchemas.name, current));
      if (!org?.sourceSchema || !org.rootAccountId) return false;
      if (actor.orgSchema === org.sourceSchema) {
        return (
          actor.accountId !== org.rootAccountId &&
          (await this.isSelfOrAncestor(
            org.sourceSchema,
            actor.accountId,
            org.rootAccountId,
            executor,
          ))
        );
      }
      current = org.sourceSchema;
    }
    return false;
  }
}
