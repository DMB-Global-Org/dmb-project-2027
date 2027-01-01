import { ROLES, type Role } from '../db/schema/enums.js';
import { can } from './can.js';
import { isAccessRole } from './roles.js';
import type {
  Action,
  Actor,
  ContactFacts,
  Decision,
  InviteRecommenderFacts,
  NewRecommenderFacts,
  Request,
  TargetFacts,
} from './types.js';

// ---------------------------------------------------------------- fixtures

// Test personas (decision 122): the five qualifications, an Administrator (the
// flag on an account with the lowest qualification) and the SuperAdministrator
// (a system account without a qualification).
type Persona = Role | 'ADMINISTRATOR' | 'SUPER_ADMINISTRATOR';
const PERSONAS: readonly Persona[] = [
  ...ROLES,
  'ADMINISTRATOR',
  'SUPER_ADMINISTRATOR',
];

const actorOf = (
  persona: Persona,
  state: Actor['state'] = 'ACTIVE',
): Actor => ({
  accountId: 'actor',
  role:
    persona === 'ADMINISTRATOR'
      ? 'GENERAL'
      : persona === 'SUPER_ADMINISTRATOR'
        ? null
        : persona,
  isAdministrator: persona === 'ADMINISTRATOR',
  isSuperAdmin: persona === 'SUPER_ADMINISTRATOR',
  state,
});

/** An ordinary, active, non-root member that is NOT in the actor's scope. */
const outsideTarget = (over: Partial<TargetFacts> = {}): TargetFacts => ({
  role: 'GENERAL',
  isAdministrator: false,
  state: 'ACTIVE',
  removed: false,
  isSelf: false,
  sameOrg: false,
  actorIsAncestor: false,
  isOrgRoot: false,
  actorIsAboveOrg: false,
  profileCompleted: true,
  awaitingSetup: false,
  secondFactorEnabled: false,
  ...over,
});

/** A member of the actor's own downline (and therefore of their organization). */
const downlineTarget = (over: Partial<TargetFacts> = {}): TargetFacts =>
  outsideTarget({ sameOrg: true, actorIsAncestor: true, ...over });

/** The Platinum at the root of another organization, below the actor's line. */
const rootBelow = (over: Partial<TargetFacts> = {}): TargetFacts =>
  outsideTarget({
    role: 'PLATINUM',
    isOrgRoot: true,
    actorIsAboveOrg: true,
    ...over,
  });

const inviteRecommender = (
  over: Partial<InviteRecommenderFacts> = {},
): InviteRecommenderFacts => ({
  actorIsAncestorOrSelf: true,
  state: 'ACTIVE',
  removed: false,
  ...over,
});

const newRecommender = (
  over: Partial<NewRecommenderFacts> = {},
): NewRecommenderFacts => ({
  ...inviteRecommender(),
  sameOrgAsTarget: true,
  isTargetOrInTargetSubtree: false,
  ...over,
});

const contactFacts = (over: Partial<ContactFacts> = {}): ContactFacts => ({
  isCaretaker: true,
  confirmed: false,
  anonymized: false,
  ...over,
});

const ok = (decision: Decision) => decision.allowed;
const reasonOf = (decision: Decision) =>
  decision.allowed ? undefined : decision.reason;

const LOW_ROLES = ROLES.filter(isAccessRole);

// ------------------------------------------------- the matrix of the spec
//
// "Uprawnienia według ról" in docs/pl/specyfikacja.md, one entry per cell.
//   none     = "nie"
//   downline = "tak, w swojej dolnej linii"
//   org      = "tak, we własnej organizacji"
//   any      = "tak"

type Scope = 'none' | 'downline' | 'org' | 'any';
type Column =
  | 'creates'
  | 'activates'
  | 'changesRoles'
  | 'setsAdministrator'
  | 'changesStatuses'
  | 'promotes'
  | 'changesRecommender';

type Row = Record<Column, Scope>;

const MATRIX: Record<
  'ordinary' | 'PLATINUM' | 'ADMINISTRATOR' | 'SUPER_ADMINISTRATOR',
  Row
> = {
  // Ogólne, Foundation, Builder, Silver
  ordinary: {
    creates: 'downline',
    activates: 'none',
    changesRoles: 'none',
    setsAdministrator: 'none',
    changesStatuses: 'none',
    promotes: 'none',
    changesRecommender: 'downline',
  },
  PLATINUM: {
    creates: 'org',
    activates: 'org',
    changesRoles: 'org',
    setsAdministrator: 'org',
    changesStatuses: 'org',
    promotes: 'org',
    changesRecommender: 'org',
  },
  ADMINISTRATOR: {
    creates: 'downline',
    activates: 'downline',
    changesRoles: 'downline',
    // The flag holder does not pass the flag on (decisions 81 and 122).
    setsAdministrator: 'none',
    changesStatuses: 'downline',
    promotes: 'downline',
    changesRecommender: 'downline',
  },
  SUPER_ADMINISTRATOR: {
    creates: 'any',
    activates: 'any',
    changesRoles: 'any',
    setsAdministrator: 'any',
    changesStatuses: 'any',
    promotes: 'any',
    changesRecommender: 'any',
  },
};

/** Request for a target that is inside (`in`) or outside (`out`) the scope. */
type Case = (position: 'in' | 'out', actor: Actor) => Request;

// For a Platinum "outside" means another organization; for the others it means
// another branch. Facts for "inside" are what the loader would produce.
const target = (position: 'in' | 'out', over: Partial<TargetFacts> = {}) =>
  position === 'in' ? downlineTarget(over) : outsideTarget(over);

const CASES: Record<Column, Case[]> = {
  creates: [
    (p) => ({
      action: 'INVITE',
      recommender: inviteRecommender({ actorIsAncestorOrSelf: p === 'in' }),
    }),
    // Import from an Amway export and the link to set a password (decision 96).
    (p) => ({
      action: 'IMPORT_STRUCTURE',
      anchor: inviteRecommender({ actorIsAncestorOrSelf: p === 'in' }),
    }),
    (p) => ({
      action: 'MANAGE_IMPORT_WAITING',
      anchor: inviteRecommender({ actorIsAncestorOrSelf: p === 'in' }),
    }),
    (p) => ({
      action: 'SEND_ACCOUNT_SETUP',
      target: target(p, {
        state: 'PENDING_ACTIVATION',
        profileCompleted: false,
        awaitingSetup: true,
      }),
    }),
  ],
  activates: [
    (p) => ({
      action: 'ACTIVATE',
      target: target(p, { state: 'PENDING_ACTIVATION' }),
    }),
    (p) => ({ action: 'DEACTIVATE', target: target(p) }),
  ],
  changesRoles: [
    (p) => ({ action: 'CHANGE_ROLE', target: target(p), newRole: 'SILVER' }),
  ],
  setsAdministrator: [
    (p) => ({ action: 'SET_ADMINISTRATOR', target: target(p), value: true }),
  ],
  changesStatuses: [(p) => ({ action: 'CHANGE_STATUS', target: target(p) })],
  promotes: [(p) => ({ action: 'PROMOTE', target: target(p) })],
  changesRecommender: [
    // Both the moved person and the new sponsor must be in scope.
    (p) => ({
      action: 'CHANGE_RECOMMENDER',
      target: target(p),
      newRecommender: newRecommender({ actorIsAncestorOrSelf: true }),
    }),
    (p) => ({
      action: 'CHANGE_RECOMMENDER',
      target: target('in'),
      newRecommender: newRecommender({ actorIsAncestorOrSelf: p === 'in' }),
    }),
  ],
};

const matrixRows: [string, Actor, Row][] = [
  ...LOW_ROLES.map((role): [string, Actor, Row] => [
    role,
    actorOf(role),
    MATRIX.ordinary,
  ]),
  ['PLATINUM', actorOf('PLATINUM'), MATRIX.PLATINUM],
  // Emerald and Diamond are Platinum levels with the same rights (decision 123).
  ['EMERALD', actorOf('EMERALD'), MATRIX.PLATINUM],
  ['DIAMOND', actorOf('DIAMOND'), MATRIX.PLATINUM],
  ['ADMINISTRATOR', actorOf('ADMINISTRATOR'), MATRIX.ADMINISTRATOR],
  [
    'SUPER_ADMINISTRATOR',
    actorOf('SUPER_ADMINISTRATOR'),
    MATRIX.SUPER_ADMINISTRATOR,
  ],
];

describe('permission matrix (docs/pl/specyfikacja.md, "Uprawnienia według ról")', () => {
  describe.each(matrixRows)('role %s', (_name, actor, row) => {
    for (const column of Object.keys(row) as Column[]) {
      const scope = row[column];

      it(`${column}: ${scope}`, () => {
        for (const build of CASES[column]) {
          const inside = ok(can(actor, build('in', actor)));
          const outside = ok(can(actor, build('out', actor)));

          if (scope === 'none') {
            expect(inside).toBe(false);
            expect(outside).toBe(false);
          } else if (scope === 'any') {
            expect(inside).toBe(true);
            expect(outside).toBe(true);
          } else {
            // 'downline' and 'org': inside yes, outside no.
            expect(inside).toBe(true);
            expect(outside).toBe(false);
          }
        }
      });
    }
  });

  it('covers every role and every column of the matrix', () => {
    expect(matrixRows.map(([name]) => name)).toEqual([
      ...LOW_ROLES,
      'PLATINUM',
      'EMERALD',
      'DIAMOND',
      'ADMINISTRATOR',
      'SUPER_ADMINISTRATOR',
    ]);
    for (const [, , row] of matrixRows) {
      expect(Object.keys(row).sort()).toEqual(Object.keys(CASES).sort());
    }
  });
});

// ------------------------------------------------------- actor preconditions

describe('actor state', () => {
  const allActions: Request[] = [
    { action: 'INVITE', recommender: inviteRecommender() },
    { action: 'INVITE_PLATINUM' },
    {
      action: 'ACTIVATE',
      target: downlineTarget({ state: 'PENDING_ACTIVATION' }),
    },
    { action: 'DEACTIVATE', target: downlineTarget() },
    { action: 'CHANGE_ROLE', target: downlineTarget(), newRole: 'SILVER' },
    { action: 'CHANGE_STATUS', target: downlineTarget() },
    { action: 'PROMOTE', target: downlineTarget() },
    {
      action: 'CHANGE_RECOMMENDER',
      target: downlineTarget(),
      newRecommender: newRecommender(),
    },
    { action: 'REMOVE_FROM_STRUCTURE', target: downlineTarget() },
    { action: 'SEND_ORG_MAILING' },
    { action: 'VIEW_AUDIT', target: downlineTarget() },
    { action: 'VIEW_STRUCTURE' },
    { action: 'UPDATE_ACCOUNT', target: downlineTarget() },
    { action: 'CHANGE_PARTNER_NUMBER', target: downlineTarget() },
    { action: 'REVOKE_INVITATION', isInviter: true },
    { action: 'IMPORT_STRUCTURE', anchor: inviteRecommender() },
    { action: 'MANAGE_IMPORT_WAITING', anchor: inviteRecommender() },
    {
      action: 'SEND_ACCOUNT_SETUP',
      target: downlineTarget({ awaitingSetup: true }),
    },
  ];

  it.each(allActions)(
    'an account awaiting activation cannot do $action',
    (request) => {
      const decision = can(
        actorOf('SUPER_ADMINISTRATOR', 'PENDING_ACTIVATION'),
        request,
      );
      expect(reasonOf(decision)).toBe('actor_not_active');
    },
  );

  it.each(allActions)('a deactivated account cannot do $action', (request) => {
    const decision = can(
      actorOf('SUPER_ADMINISTRATOR', 'DEACTIVATED'),
      request,
    );
    expect(reasonOf(decision)).toBe('actor_not_active');
  });

  it.each(['PENDING_ACTIVATION', 'ACTIVE'] as const)(
    'an account in state %s may fill in its profile',
    (state) => {
      expect(
        ok(
          can(actorOf('GENERAL', state), {
            action: 'UPDATE_OWN_PROFILE',
            profileCompleted: false,
          }),
        ),
      ).toBe(true);
    },
  );

  // Decision 117: a completed profile waits for the activation unchanged.
  it('a pending account cannot change a profile it has completed', () => {
    expect(
      reasonOf(
        can(actorOf('GENERAL', 'PENDING_ACTIVATION'), {
          action: 'UPDATE_OWN_PROFILE',
          profileCompleted: true,
        }),
      ),
    ).toBe('profile_locked');
  });

  it('an active account may change a completed profile', () => {
    expect(
      ok(
        can(actorOf('GENERAL', 'ACTIVE'), {
          action: 'UPDATE_OWN_PROFILE',
          profileCompleted: true,
        }),
      ),
    ).toBe(true);
  });

  it.each([true, false])(
    'a deactivated account may not update its profile (completed: %s)',
    (profileCompleted) => {
      expect(
        reasonOf(
          can(actorOf('GENERAL', 'DEACTIVATED'), {
            action: 'UPDATE_OWN_PROFILE',
            profileCompleted,
          }),
        ),
      ).toBe('actor_not_active');
    },
  );
});

// ------------------------------------------------------ rules beyond the grid

describe('nobody acts on themselves', () => {
  const self = downlineTarget({ isSelf: true });
  const actions: Request[] = [
    { action: 'ACTIVATE', target: { ...self, state: 'PENDING_ACTIVATION' } },
    { action: 'DEACTIVATE', target: self },
    { action: 'CHANGE_ROLE', target: self, newRole: 'SILVER' },
    { action: 'CHANGE_STATUS', target: self },
    { action: 'PROMOTE', target: self },
    { action: 'REMOVE_FROM_STRUCTURE', target: self },
    // Own data goes through UPDATE_OWN_PROFILE.
    { action: 'UPDATE_ACCOUNT', target: self },
    { action: 'CHANGE_PARTNER_NUMBER', target: self },
    {
      action: 'CHANGE_RECOMMENDER',
      target: self,
      newRecommender: newRecommender(),
    },
  ];

  it.each(['PLATINUM', 'ADMINISTRATOR', 'SUPER_ADMINISTRATOR'] as const)(
    '%s cannot change their own role, status, activation or place',
    (role) => {
      for (const request of actions) {
        expect(reasonOf(can(actorOf(role), request))).toBe('self');
      }
    },
  );
});

describe('removed accounts', () => {
  it.each([
    'ACTIVATE',
    'DEACTIVATE',
    'CHANGE_STATUS',
    'PROMOTE',
    'REMOVE_FROM_STRUCTURE',
  ] as const)('nobody can %s a removed account', (action) => {
    const request = {
      action,
      target: downlineTarget({ removed: true }),
    } as Request;
    expect(reasonOf(can(actorOf('SUPER_ADMINISTRATOR'), request))).toBe(
      'target_removed',
    );
  });

  it('a removed account cannot be a sponsor, new or in an invitation', () => {
    expect(
      reasonOf(
        can(actorOf('SUPER_ADMINISTRATOR'), {
          action: 'CHANGE_RECOMMENDER',
          target: downlineTarget(),
          newRecommender: newRecommender({ removed: true }),
        }),
      ),
    ).toBe('recommender_removed');
    expect(
      reasonOf(
        can(actorOf('PLATINUM'), {
          action: 'INVITE',
          recommender: inviteRecommender({ removed: true }),
        }),
      ),
    ).toBe('recommender_removed');
  });
});

describe('roles (decisions 64, 70 and 122)', () => {
  const change = (
    actor: Actor,
    newRole: Role,
    t: TargetFacts = downlineTarget(),
  ) => can(actor, { action: 'CHANGE_ROLE', target: t, newRole });

  it.each(['PLATINUM', 'ADMINISTRATOR', 'SUPER_ADMINISTRATOR'] as const)(
    '%s may switch a member between the access roles',
    (role) => {
      for (const newRole of LOW_ROLES) {
        expect(ok(change(actorOf(role), newRole))).toBe(true);
      }
    },
  );

  it('Platinum is reached only through PROMOTE', () => {
    for (const role of [
      'PLATINUM',
      'ADMINISTRATOR',
      'SUPER_ADMINISTRATOR',
    ] as const) {
      expect(reasonOf(change(actorOf(role), 'PLATINUM'))).toBe('use_promote');
    }
  });

  it('an Administrator qualification does not stop a change of the qualification', () => {
    const administrator = downlineTarget({ isAdministrator: true });
    expect(ok(change(actorOf('PLATINUM'), 'SILVER', administrator))).toBe(true);
  });

  describe('the qualification of the head of an organization (decisions 64 and 123)', () => {
    const LEVELS = ['PLATINUM', 'EMERALD', 'DIAMOND'] as const;

    it.each(['PLATINUM', 'EMERALD', 'DIAMOND', 'ADMINISTRATOR'] as const)(
      'is changed between Platinum, Emerald and Diamond by %s above the organization',
      (role) => {
        for (const newRole of LEVELS) {
          expect(ok(change(actorOf(role), newRole, rootBelow()))).toBe(true);
        }
      },
    );

    it('is changed by a SuperAdministrator too', () => {
      for (const newRole of LEVELS) {
        expect(
          ok(change(actorOf('SUPER_ADMINISTRATOR'), newRole, rootBelow())),
        ).toBe(true);
      }
    });

    it('is never lowered below Platinum, even by a SuperAdministrator', () => {
      const actor = actorOf('SUPER_ADMINISTRATOR');
      for (const newRole of LOW_ROLES) {
        expect(reasonOf(change(actor, newRole, rootBelow()))).toBe(
          'root_locked',
        );
      }
    });

    it('is not changed from outside the line above the organization', () => {
      for (const role of ['PLATINUM', 'ADMINISTRATOR'] as const) {
        expect(
          reasonOf(
            change(
              actorOf(role),
              'EMERALD',
              rootBelow({ actorIsAboveOrg: false }),
            ),
          ),
        ).toBe('not_in_scope');
      }
      for (const role of LOW_ROLES) {
        expect(reasonOf(change(actorOf(role), 'EMERALD', rootBelow()))).toBe(
          'insufficient_role',
        );
      }
    });

    it('is not changed by the holder themselves', () => {
      expect(
        reasonOf(
          change(actorOf('DIAMOND'), 'EMERALD', rootBelow({ isSelf: true })),
        ),
      ).toBe('self');
    });

    it('Emerald and Diamond are not given to anybody else', () => {
      for (const newRole of ['EMERALD', 'DIAMOND'] as const) {
        expect(reasonOf(change(actorOf('SUPER_ADMINISTRATOR'), newRole))).toBe(
          'role_not_assignable',
        );
      }
    });

    it('a head of an organization cannot be promoted again', () => {
      for (const role of ['EMERALD', 'DIAMOND'] as const) {
        expect(
          reasonOf(
            can(actorOf('SUPER_ADMINISTRATOR'), {
              action: 'PROMOTE',
              target: downlineTarget({ role }),
            }),
          ),
        ).toBe('already_platinum');
      }
    });
  });
});

describe('the Administrator flag (decision 122)', () => {
  const set = (actor: Actor, t: TargetFacts, value = true) =>
    can(actor, { action: 'SET_ADMINISTRATOR', target: t, value });

  it('a SuperAdministrator sets and clears it anywhere, also on a Platinum', () => {
    const actor = actorOf('SUPER_ADMINISTRATOR');
    expect(ok(set(actor, outsideTarget()))).toBe(true);
    expect(ok(set(actor, rootBelow()))).toBe(true);
    expect(
      ok(set(actor, outsideTarget({ isAdministrator: true }), false)),
    ).toBe(true);
  });

  it('a Platinum sets and clears it for any other account of their organization', () => {
    const actor = actorOf('PLATINUM');
    expect(ok(set(actor, downlineTarget()))).toBe(true);
    expect(
      ok(set(actor, downlineTarget({ isAdministrator: true }), false)),
    ).toBe(true);
    expect(reasonOf(set(actor, outsideTarget()))).toBe('not_in_scope');
  });

  it('a Platinum cannot set it on another Platinum (the root of an organization)', () => {
    expect(reasonOf(set(actorOf('PLATINUM'), rootBelow()))).toBe(
      'not_in_scope',
    );
    expect(
      reasonOf(set(actorOf('PLATINUM'), downlineTarget({ isOrgRoot: true }))),
    ).toBe('root_locked');
  });

  it('an Administrator and the ordinary roles cannot pass the flag on', () => {
    for (const role of ['ADMINISTRATOR', ...LOW_ROLES] as const) {
      expect(reasonOf(set(actorOf(role), downlineTarget()))).toBe(
        'role_not_assignable',
      );
    }
  });

  it('nobody sets it on themselves, and a no-op is refused', () => {
    expect(
      reasonOf(
        set(actorOf('SUPER_ADMINISTRATOR'), downlineTarget({ isSelf: true })),
      ),
    ).toBe('self');
    expect(
      reasonOf(
        set(actorOf('PLATINUM'), downlineTarget({ isAdministrator: true })),
      ),
    ).toBe('invalid_state');
  });

  it('scopes add up: a Platinum with the flag also manages the root of an organization below its line', () => {
    const both: Actor = { ...actorOf('PLATINUM'), isAdministrator: true };
    const plain = actorOf('PLATINUM');
    const activation = (a: Actor) =>
      can(a, {
        action: 'ACTIVATE',
        target: rootBelow({ state: 'PENDING_ACTIVATION' }),
      });
    expect(ok(activation(both))).toBe(true);
    expect(ok(activation(plain))).toBe(false);
  });
});

describe('promotion to Platinum', () => {
  const promote = (actor: Actor, t: TargetFacts) =>
    can(actor, { action: 'PROMOTE', target: t });

  it('needs an activated target', () => {
    for (const state of ['PENDING_ACTIVATION', 'DEACTIVATED'] as const) {
      expect(
        reasonOf(promote(actorOf('PLATINUM'), downlineTarget({ state }))),
      ).toBe('invalid_state');
    }
  });

  it('works for every access role of the target', () => {
    for (const role of LOW_ROLES) {
      expect(ok(promote(actorOf('PLATINUM'), downlineTarget({ role })))).toBe(
        true,
      );
    }
  });

  it('is allowed for an account that has the Administrator flag', () => {
    expect(
      ok(
        promote(
          actorOf('SUPER_ADMINISTRATOR'),
          downlineTarget({ isAdministrator: true }),
        ),
      ),
    ).toBe(true);
  });

  it('is refused for someone who already is a Platinum', () => {
    expect(reasonOf(promote(actorOf('SUPER_ADMINISTRATOR'), rootBelow()))).toBe(
      'already_platinum',
    );
  });
});

describe('activation and status of a Platinum', () => {
  const activate = (actor: Actor, t: TargetFacts) =>
    can(actor, { action: 'ACTIVATE', target: t });
  const setStatus = (actor: Actor, t: TargetFacts) =>
    can(actor, { action: 'CHANGE_STATUS', target: t });
  const pendingRoot = rootBelow({ state: 'PENDING_ACTIVATION' });

  it('is activated by a SuperAdministrator or an Administrator above the organization', () => {
    expect(ok(activate(actorOf('SUPER_ADMINISTRATOR'), pendingRoot))).toBe(
      true,
    );
    expect(ok(activate(actorOf('ADMINISTRATOR'), pendingRoot))).toBe(true);
  });

  it('is not activated by a Platinum above the organization, nor by an Administrator elsewhere', () => {
    expect(ok(activate(actorOf('PLATINUM'), pendingRoot))).toBe(false);
    expect(
      ok(
        activate(actorOf('ADMINISTRATOR'), {
          ...pendingRoot,
          actorIsAboveOrg: false,
        }),
      ),
    ).toBe(false);
  });

  it('has its status set by Platinum and Administrator above it, and by a SuperAdministrator', () => {
    for (const role of [
      'PLATINUM',
      'ADMINISTRATOR',
      'SUPER_ADMINISTRATOR',
    ] as const) {
      expect(ok(setStatus(actorOf(role), rootBelow()))).toBe(true);
    }
  });

  it('has its status refused to anyone not above the organization', () => {
    for (const role of ['PLATINUM', 'ADMINISTRATOR'] as const) {
      expect(
        ok(setStatus(actorOf(role), rootBelow({ actorIsAboveOrg: false }))),
      ).toBe(false);
    }
    for (const role of LOW_ROLES) {
      expect(ok(setStatus(actorOf(role), rootBelow()))).toBe(false);
    }
  });
});

describe('activation state machine', () => {
  const act = (
    action: 'ACTIVATE' | 'DEACTIVATE',
    state: TargetFacts['state'],
  ) => can(actorOf('PLATINUM'), { action, target: downlineTarget({ state }) });

  it('activates accounts that are pending or deactivated, not active ones', () => {
    expect(ok(act('ACTIVATE', 'PENDING_ACTIVATION'))).toBe(true);
    expect(ok(act('ACTIVATE', 'DEACTIVATED'))).toBe(true);
    expect(reasonOf(act('ACTIVATE', 'ACTIVE'))).toBe('invalid_state');
  });

  it('deactivates accounts that are pending or active, not deactivated ones', () => {
    expect(ok(act('DEACTIVATE', 'ACTIVE'))).toBe(true);
    expect(ok(act('DEACTIVATE', 'PENDING_ACTIVATION'))).toBe(true);
    expect(reasonOf(act('DEACTIVATE', 'DEACTIVATED'))).toBe('invalid_state');
  });
});

describe('change of sponsor (decision 71)', () => {
  const move = (actor: Actor, t: TargetFacts, rec: NewRecommenderFacts) =>
    can(actor, {
      action: 'CHANGE_RECOMMENDER',
      target: t,
      newRecommender: rec,
    });

  it.each([...LOW_ROLES, 'PLATINUM', 'ADMINISTRATOR'] as const)(
    '%s may rearrange their own downline',
    (role) => {
      expect(ok(move(actorOf(role), downlineTarget(), newRecommender()))).toBe(
        true,
      );
    },
  );

  it('lets the actor name themselves as the new sponsor', () => {
    // actorIsAncestorOrSelf covers "self": the actor is the new sponsor.
    expect(
      ok(
        move(
          actorOf('SILVER'),
          downlineTarget(),
          newRecommender({ actorIsAncestorOrSelf: true }),
        ),
      ),
    ).toBe(true);
  });

  it('lets a SuperAdministrator move people under a pending account (decision 110)', () => {
    expect(
      ok(
        move(
          actorOf('SUPER_ADMINISTRATOR'),
          outsideTarget(),
          newRecommender({ state: 'PENDING_ACTIVATION' }),
        ),
      ),
    ).toBe(true);
  });

  it.each(['PENDING_ACTIVATION', 'DEACTIVATED'] as const)(
    'refuses a new sponsor in state %s (decision 86)',
    (state) => {
      for (const role of [...LOW_ROLES, 'PLATINUM', 'ADMINISTRATOR'] as const) {
        expect(
          reasonOf(
            move(actorOf(role), downlineTarget(), newRecommender({ state })),
          ),
        ).toBe('recommender_not_active');
      }
      if (state === 'DEACTIVATED') {
        expect(
          reasonOf(
            move(
              actorOf('SUPER_ADMINISTRATOR'),
              outsideTarget(),
              newRecommender({ state }),
            ),
          ),
        ).toBe('recommender_not_active');
      }
    },
  );

  it('refuses a cycle: the new sponsor is the person or in their downline', () => {
    expect(
      reasonOf(
        move(
          actorOf('PLATINUM'),
          downlineTarget(),
          newRecommender({ isTargetOrInTargetSubtree: true }),
        ),
      ),
    ).toBe('cycle');
  });

  it('refuses a new sponsor from another organization (rule 6)', () => {
    expect(
      reasonOf(
        move(
          actorOf('PLATINUM'),
          downlineTarget(),
          newRecommender({ sameOrgAsTarget: false }),
        ),
      ),
    ).toBe('other_org');
  });

  it("refuses moving a person who is not in the actor's downline", () => {
    expect(
      reasonOf(move(actorOf('SILVER'), outsideTarget(), newRecommender())),
    ).toBe('not_in_scope');
  });

  it('refuses a new sponsor the actor is not above', () => {
    expect(
      reasonOf(
        move(
          actorOf('SILVER'),
          downlineTarget(),
          newRecommender({ actorIsAncestorOrSelf: false }),
        ),
      ),
    ).toBe('not_in_scope');
  });

  it('never moves the root of an organization', () => {
    for (const role of [
      'PLATINUM',
      'ADMINISTRATOR',
      'SUPER_ADMINISTRATOR',
    ] as const) {
      expect(reasonOf(move(actorOf(role), rootBelow(), newRecommender()))).toBe(
        'root_locked',
      );
    }
  });

  it('does not bind a SuperAdministrator to the sponsor chain, but still forbids cycles and other organizations', () => {
    const superAdmin = actorOf('SUPER_ADMINISTRATOR');
    expect(
      ok(
        move(
          superAdmin,
          outsideTarget(),
          newRecommender({ actorIsAncestorOrSelf: false }),
        ),
      ),
    ).toBe(true);
    expect(
      reasonOf(
        move(
          superAdmin,
          outsideTarget(),
          newRecommender({ isTargetOrInTargetSubtree: true }),
        ),
      ),
    ).toBe('cycle');
    expect(
      reasonOf(
        move(
          superAdmin,
          outsideTarget(),
          newRecommender({ sameOrgAsTarget: false }),
        ),
      ),
    ).toBe('other_org');
  });
});

describe('removal from the structure (decisions 72 and 79)', () => {
  const remove = (actor: Actor, t: TargetFacts) =>
    can(actor, { action: 'REMOVE_FROM_STRUCTURE', target: t });

  it('is for Platinum, Administrator and SuperAdministrator only', () => {
    for (const role of LOW_ROLES) {
      expect(reasonOf(remove(actorOf(role), downlineTarget()))).toBe(
        'insufficient_role',
      );
    }
    for (const role of [
      'PLATINUM',
      'ADMINISTRATOR',
      'SUPER_ADMINISTRATOR',
    ] as const) {
      expect(ok(remove(actorOf(role), downlineTarget()))).toBe(true);
    }
  });

  it('never removes the root of an organization', () => {
    expect(reasonOf(remove(actorOf('SUPER_ADMINISTRATOR'), rootBelow()))).toBe(
      'root_locked',
    );
  });
});

describe('invitations', () => {
  it('only a SuperAdministrator invites a Platinum', () => {
    for (const role of PERSONAS) {
      expect(ok(can(actorOf(role), { action: 'INVITE_PLATINUM' }))).toBe(
        role === 'SUPER_ADMINISTRATOR',
      );
    }
  });

  it('names as sponsor only someone able to operate (decision 73)', () => {
    for (const state of ['PENDING_ACTIVATION', 'DEACTIVATED'] as const) {
      expect(
        reasonOf(
          can(actorOf('PLATINUM'), {
            action: 'INVITE',
            recommender: inviteRecommender({ state }),
          }),
        ),
      ).toBe('recommender_not_active');
    }
  });
});

describe('mailing and audit log', () => {
  it('organizational mailing is for Platinum and above', () => {
    for (const role of PERSONAS) {
      expect(ok(can(actorOf(role), { action: 'SEND_ORG_MAILING' }))).toBe(
        role === 'PLATINUM' ||
          role === 'EMERALD' ||
          role === 'DIAMOND' ||
          role === 'ADMINISTRATOR' ||
          role === 'SUPER_ADMINISTRATOR',
      );
    }
  });

  it('the log is seen without limits by a SuperAdministrator, in their downline by an Administrator and in their structure by a Platinum', () => {
    const view = (role: Persona, t: TargetFacts) =>
      ok(can(actorOf(role), { action: 'VIEW_AUDIT', target: t }));

    expect(view('SUPER_ADMINISTRATOR', outsideTarget())).toBe(true);
    expect(view('ADMINISTRATOR', downlineTarget())).toBe(true);
    expect(view('ADMINISTRATOR', outsideTarget({ sameOrg: true }))).toBe(false);
    expect(view('PLATINUM', downlineTarget())).toBe(true);
    expect(view('PLATINUM', outsideTarget())).toBe(false);
    for (const role of LOW_ROLES) {
      expect(view(role, downlineTarget())).toBe(false);
    }
  });
});

describe('account data and structure view (decision 85)', () => {
  const update = (role: Persona, t: TargetFacts) =>
    can(actorOf(role), { action: 'UPDATE_ACCOUNT', target: t });

  it('name and phone of another account: Platinum in the organization, Administrator in the downline, SuperAdministrator everywhere', () => {
    expect(ok(update('PLATINUM', downlineTarget()))).toBe(true);
    expect(ok(update('PLATINUM', outsideTarget()))).toBe(false);
    expect(ok(update('ADMINISTRATOR', downlineTarget()))).toBe(true);
    expect(ok(update('ADMINISTRATOR', outsideTarget({ sameOrg: true })))).toBe(
      false,
    );
    expect(ok(update('SUPER_ADMINISTRATOR', outsideTarget()))).toBe(true);
  });

  it.each(LOW_ROLES)('%s cannot edit anybody else', (role) => {
    expect(reasonOf(update(role, downlineTarget()))).toBe('insufficient_role');
  });

  it('a removed account cannot be edited', () => {
    expect(
      reasonOf(update('SUPER_ADMINISTRATOR', outsideTarget({ removed: true }))),
    ).toBe('target_removed');
  });

  it('the root of an organization is edited only from above it', () => {
    expect(ok(update('PLATINUM', rootBelow()))).toBe(false);
    expect(ok(update('ADMINISTRATOR', rootBelow()))).toBe(true);
    expect(
      ok(update('ADMINISTRATOR', rootBelow({ actorIsAboveOrg: false }))),
    ).toBe(false);
    expect(ok(update('SUPER_ADMINISTRATOR', rootBelow()))).toBe(true);
  });

  it('the Partner number is edited only by a SuperAdministrator', () => {
    for (const role of PERSONAS) {
      expect(
        ok(
          can(actorOf(role), {
            action: 'CHANGE_PARTNER_NUMBER',
            target: downlineTarget(),
          }),
        ),
      ).toBe(role === 'SUPER_ADMINISTRATOR');
    }
  });

  it('every active account may view the structure below it', () => {
    for (const role of PERSONAS) {
      expect(ok(can(actorOf(role), { action: 'VIEW_STRUCTURE' }))).toBe(true);
    }
  });

  it('an invitation is revoked by its author or a SuperAdministrator', () => {
    const revoke = (role: Persona, isInviter: boolean) =>
      can(actorOf(role), { action: 'REVOKE_INVITATION', isInviter });
    for (const role of PERSONAS) {
      expect(ok(revoke(role, true))).toBe(true);
      expect(ok(revoke(role, false))).toBe(role === 'SUPER_ADMINISTRATOR');
    }
    expect(reasonOf(revoke('ADMINISTRATOR', false))).toBe('not_in_scope');
  });
});

// Adding an action without deciding who may do it must break this test.
describe('completeness', () => {
  it('every action is decided for every role', () => {
    const everything: Record<Action, Request> = {
      INVITE: { action: 'INVITE', recommender: inviteRecommender() },
      INVITE_PLATINUM: { action: 'INVITE_PLATINUM' },
      SET_ADMINISTRATOR: {
        action: 'SET_ADMINISTRATOR',
        target: downlineTarget(),
        value: true,
      },
      ACTIVATE: {
        action: 'ACTIVATE',
        target: downlineTarget({ state: 'PENDING_ACTIVATION' }),
      },
      DEACTIVATE: { action: 'DEACTIVATE', target: downlineTarget() },
      CHANGE_ROLE: {
        action: 'CHANGE_ROLE',
        target: downlineTarget(),
        newRole: 'SILVER',
      },
      CHANGE_STATUS: { action: 'CHANGE_STATUS', target: downlineTarget() },
      PROMOTE: { action: 'PROMOTE', target: downlineTarget() },
      CHANGE_RECOMMENDER: {
        action: 'CHANGE_RECOMMENDER',
        target: downlineTarget(),
        newRecommender: newRecommender(),
      },
      REMOVE_FROM_STRUCTURE: {
        action: 'REMOVE_FROM_STRUCTURE',
        target: downlineTarget(),
      },
      SEND_ORG_MAILING: { action: 'SEND_ORG_MAILING' },
      VIEW_AUDIT: { action: 'VIEW_AUDIT', target: downlineTarget() },
      VIEW_STRUCTURE: { action: 'VIEW_STRUCTURE' },
      UPDATE_ACCOUNT: { action: 'UPDATE_ACCOUNT', target: downlineTarget() },
      CHANGE_PARTNER_NUMBER: {
        action: 'CHANGE_PARTNER_NUMBER',
        target: downlineTarget(),
      },
      REVOKE_INVITATION: { action: 'REVOKE_INVITATION', isInviter: true },
      UPDATE_OWN_PROFILE: {
        action: 'UPDATE_OWN_PROFILE',
        profileCompleted: false,
      },
      IMPORT_STRUCTURE: {
        action: 'IMPORT_STRUCTURE',
        anchor: inviteRecommender(),
      },
      MANAGE_IMPORT_WAITING: {
        action: 'MANAGE_IMPORT_WAITING',
        anchor: inviteRecommender(),
      },
      SEND_ACCOUNT_SETUP: {
        action: 'SEND_ACCOUNT_SETUP',
        target: downlineTarget({ awaitingSetup: true }),
      },
      CHANGE_ACCOUNT_EMAIL: {
        action: 'CHANGE_ACCOUNT_EMAIL',
        target: downlineTarget({ awaitingSetup: true }),
      },
      RESET_SECOND_FACTOR: {
        action: 'RESET_SECOND_FACTOR',
        target: downlineTarget({ secondFactorEnabled: true }),
      },
      CONTACT_CREATE: { action: 'CONTACT_CREATE', rulesAccepted: true },
      CONTACT_VIEW: { action: 'CONTACT_VIEW', contact: contactFacts() },
      CONTACT_UPDATE: { action: 'CONTACT_UPDATE', contact: contactFacts() },
      CONTACT_DELETE: { action: 'CONTACT_DELETE', contact: contactFacts() },
      MANAGE_CONTACT_SETTINGS: { action: 'MANAGE_CONTACT_SETTINGS' },
      MANAGE_MESSAGES: { action: 'MANAGE_MESSAGES' },
      CONTACT_EVENT_ADD: {
        action: 'CONTACT_EVENT_ADD',
        contact: contactFacts(),
      },
      CONTACT_EVENT_CHANGE: {
        action: 'CONTACT_EVENT_CHANGE',
        contact: contactFacts(),
        isAuthor: true,
      },
      CONTACT_HAND_OVER: {
        action: 'CONTACT_HAND_OVER',
        contact: contactFacts(),
        isPartner: false,
      },
      CONTACT_REASSIGN: {
        action: 'CONTACT_REASSIGN',
        target: downlineTarget(),
      },
    };

    for (const request of Object.values(everything)) {
      for (const role of PERSONAS) {
        expect(typeof can(actorOf(role), request).allowed).toBe('boolean');
      }
    }
  });
});

describe('activation needs a completed profile (decision 95)', () => {
  const activate = (actor: Actor, t: TargetFacts) =>
    can(actor, { action: 'ACTIVATE', target: t });
  const deactivate = (actor: Actor, t: TargetFacts) =>
    can(actor, { action: 'DEACTIVATE', target: t });
  const pending = (over: Partial<TargetFacts> = {}) =>
    downlineTarget({ state: 'PENDING_ACTIVATION', ...over });

  it('refuses activation without a completed profile, for every role that may activate', () => {
    for (const role of [
      'PLATINUM',
      'ADMINISTRATOR',
      'SUPER_ADMINISTRATOR',
    ] as const) {
      expect(
        reasonOf(activate(actorOf(role), pending({ profileCompleted: false }))),
      ).toBe('profile_incomplete');
      expect(ok(activate(actorOf(role), pending()))).toBe(true);
    }
  });

  it('applies to the root Platinum', () => {
    expect(
      reasonOf(
        activate(
          actorOf('SUPER_ADMINISTRATOR'),
          rootBelow({ state: 'PENDING_ACTIVATION', profileCompleted: false }),
        ),
      ),
    ).toBe('profile_incomplete');
  });

  it('does not stop unblocking, which stays within the same scope (decision 106)', () => {
    const blocked = pending({ state: 'DEACTIVATED', profileCompleted: false });
    for (const role of [
      'PLATINUM',
      'ADMINISTRATOR',
      'SUPER_ADMINISTRATOR',
    ] as const) {
      expect(ok(activate(actorOf(role), blocked))).toBe(true);
    }
    expect(ok(activate(actorOf('GENERAL'), blocked))).toBe(false);
  });

  it('does not affect deactivation, and an active account still reports invalid_state', () => {
    expect(
      ok(
        deactivate(
          actorOf('PLATINUM'),
          downlineTarget({ profileCompleted: false }),
        ),
      ),
    ).toBe(true);
    expect(
      reasonOf(
        activate(
          actorOf('PLATINUM'),
          downlineTarget({ profileCompleted: false }),
        ),
      ),
    ).toBe('invalid_state');
  });
});

describe('import from an Amway export (decision 96)', () => {
  const importUnder = (actor: Actor, anchor: InviteRecommenderFacts) =>
    can(actor, { action: 'IMPORT_STRUCTURE', anchor });

  it('needs an active anchor that is not removed', () => {
    const actor = actorOf('GENERAL');
    expect(
      reasonOf(
        importUnder(actor, inviteRecommender({ state: 'PENDING_ACTIVATION' })),
      ),
    ).toBe('recommender_not_active');
    expect(
      reasonOf(importUnder(actor, inviteRecommender({ removed: true }))),
    ).toBe('recommender_removed');
    expect(ok(importUnder(actor, inviteRecommender()))).toBe(true);
  });

  it.each(['INVITE', 'IMPORT_STRUCTURE', 'MANAGE_IMPORT_WAITING'] as const)(
    '%s: a pending sponsor or anchor only for a SuperAdministrator, a blocked or removed one for nobody (decisions 110 and 112)',
    (action) => {
      const under = (role: Persona, over: Partial<InviteRecommenderFacts>) =>
        can(
          actorOf(role),
          action === 'INVITE'
            ? { action, recommender: inviteRecommender(over) }
            : { action, anchor: inviteRecommender(over) },
        );
      const pending = { state: 'PENDING_ACTIVATION' } as const;

      expect(ok(under('SUPER_ADMINISTRATOR', pending))).toBe(true);
      for (const role of PERSONAS.filter((r) => r !== 'SUPER_ADMINISTRATOR')) {
        expect(reasonOf(under(role, pending))).toBe('recommender_not_active');
      }
      expect(
        reasonOf(under('SUPER_ADMINISTRATOR', { state: 'DEACTIVATED' })),
      ).toBe('recommender_not_active');
      expect(
        reasonOf(under('SUPER_ADMINISTRATOR', { ...pending, removed: true })),
      ).toBe('recommender_removed');
    },
  );
});

describe('correcting the e-mail before a password is set (decision 108)', () => {
  const change = (actor: Actor, over: Partial<TargetFacts> = {}) =>
    can(actor, {
      action: 'CHANGE_ACCOUNT_EMAIL',
      target: downlineTarget({
        state: 'PENDING_ACTIVATION',
        profileCompleted: false,
        awaitingSetup: true,
        ...over,
      }),
    });

  it('is for the roles that correct name and phone, not for every upline', () => {
    for (const role of LOW_ROLES) {
      expect(ok(change(actorOf(role)))).toBe(false);
    }
    for (const role of [
      'PLATINUM',
      'ADMINISTRATOR',
      'SUPER_ADMINISTRATOR',
    ] as const) {
      expect(ok(change(actorOf(role)))).toBe(true);
    }
  });

  it('stays inside the scope of the role', () => {
    expect(ok(change(actorOf('PLATINUM'), { sameOrg: false }))).toBe(false);
    expect(
      ok(change(actorOf('ADMINISTRATOR'), { actorIsAncestor: false })),
    ).toBe(false);
  });

  it('ends once the holder has a password', () => {
    expect(
      reasonOf(
        change(actorOf('SUPER_ADMINISTRATOR'), { awaitingSetup: false }),
      ),
    ).toBe('invalid_state');
  });

  it('never applies to a removed or own account', () => {
    const actor = actorOf('SUPER_ADMINISTRATOR');
    expect(reasonOf(change(actor, { removed: true }))).toBe('target_removed');
    expect(reasonOf(change(actor, { isSelf: true }))).toBe('self');
  });
});

describe('the link to set a password (decision 96)', () => {
  const send = (actor: Actor, t: TargetFacts) =>
    can(actor, { action: 'SEND_ACCOUNT_SETUP', target: t });
  const imported = (over: Partial<TargetFacts> = {}) =>
    downlineTarget({
      state: 'PENDING_ACTIVATION',
      profileCompleted: false,
      awaitingSetup: true,
      ...over,
    });

  it('goes only to an account that has no password yet', () => {
    for (const role of PERSONAS) {
      expect(
        reasonOf(send(actorOf(role), imported({ awaitingSetup: false }))),
      ).toBe('invalid_state');
    }
  });

  it('does not go to a deactivated, removed or own account', () => {
    const actor = actorOf('SUPER_ADMINISTRATOR');
    expect(reasonOf(send(actor, imported({ state: 'DEACTIVATED' })))).toBe(
      'invalid_state',
    );
    expect(reasonOf(send(actor, imported({ removed: true })))).toBe(
      'target_removed',
    );
    expect(reasonOf(send(actor, imported({ isSelf: true })))).toBe('self');
  });

  it('any active role sends it to their downline, nobody outside it but the SuperAdministrator', () => {
    for (const role of LOW_ROLES) {
      expect(ok(send(actorOf(role), imported()))).toBe(true);
      expect(
        reasonOf(
          send(
            actorOf(role),
            imported({ sameOrg: true, actorIsAncestor: false }),
          ),
        ),
      ).toBe('not_in_scope');
    }
    expect(
      ok(
        send(
          actorOf('SUPER_ADMINISTRATOR'),
          imported({ sameOrg: false, actorIsAncestor: false }),
        ),
      ),
    ).toBe(true);
  });
});

// Turning somebody else's 2FA off (decision 124): each row of the permission
// table, plus the limits shared with the other account actions.
describe('can: RESET_SECOND_FACTOR', () => {
  const enabled = { secondFactorEnabled: true };
  const reset = (persona: Persona, facts: TargetFacts) =>
    can(actorOf(persona), { action: 'RESET_SECOND_FACTOR', target: facts });

  it.each(PERSONAS)(
    'lets %s reset somebody in their own downline',
    (persona) => {
      expect(reset(persona, downlineTarget(enabled))).toEqual({
        allowed: true,
      });
    },
  );

  it.each(PERSONAS)('%s outside their scope', (persona) => {
    expect(reset(persona, outsideTarget(enabled)).allowed).toBe(
      persona === 'SUPER_ADMINISTRATOR',
    );
  });

  it('lets a Platinum reset anybody in their own organization', () => {
    expect(
      reset('PLATINUM', outsideTarget({ ...enabled, sameOrg: true })),
    ).toEqual({ allowed: true });
  });

  it('refuses when there is nothing to turn off', () => {
    expect(reset('SUPER_ADMINISTRATOR', downlineTarget())).toEqual({
      allowed: false,
      reason: 'invalid_state',
    });
  });

  it('refuses for oneself, a removed account and an actor awaiting activation', () => {
    expect(
      reset('SUPER_ADMINISTRATOR', outsideTarget({ ...enabled, isSelf: true }))
        .allowed,
    ).toBe(false);
    expect(
      reset('PLATINUM', downlineTarget({ ...enabled, removed: true })).allowed,
    ).toBe(false);
    expect(
      can(actorOf('PLATINUM', 'PENDING_ACTIVATION'), {
        action: 'RESET_SECOND_FACTOR',
        target: downlineTarget(enabled),
      }).allowed,
    ).toBe(false);
  });
});

describe('contacts (decisions 141, 142 and 148)', () => {
  const PARTNERS = PERSONAS.filter((p) => p !== 'SUPER_ADMINISTRATOR');
  const superAdmin = actorOf('SUPER_ADMINISTRATOR');
  const onContact = [
    'CONTACT_VIEW',
    'CONTACT_UPDATE',
    'CONTACT_DELETE',
  ] as const;

  describe.each(PARTNERS)('%s', (persona) => {
    const actor = actorOf(persona);

    it('adds people once the rules are accepted', () => {
      expect(
        ok(can(actor, { action: 'CONTACT_CREATE', rulesAccepted: true })),
      ).toBe(true);
      expect(
        reasonOf(
          can(actor, { action: 'CONTACT_CREATE', rulesAccepted: false }),
        ),
      ).toBe('rules_not_accepted');
    });

    it('uses and deletes an unconfirmed contact in their care', () => {
      for (const action of onContact) {
        expect(ok(can(actor, { action, contact: contactFacts() }))).toBe(true);
      }
    });

    it("sees nothing of somebody else's contact, whatever the role", () => {
      for (const action of onContact) {
        const contact = contactFacts({ isCaretaker: false });
        expect(reasonOf(can(actor, { action, contact }))).toBe('not_caretaker');
      }
    });

    it('keeps a confirmed record', () => {
      const contact = contactFacts({ confirmed: true });
      expect(ok(can(actor, { action: 'CONTACT_UPDATE', contact }))).toBe(true);
      expect(reasonOf(can(actor, { action: 'CONTACT_DELETE', contact }))).toBe(
        'contact_confirmed',
      );
    });

    it('records events and changes only their own', () => {
      const contact = contactFacts({ confirmed: true });
      expect(ok(can(actor, { action: 'CONTACT_EVENT_ADD', contact }))).toBe(
        true,
      );
      const change = (isAuthor: boolean) =>
        can(actor, { action: 'CONTACT_EVENT_CHANGE', contact, isAuthor });
      expect(ok(change(true))).toBe(true);
      expect(reasonOf(change(false))).toBe('not_event_author');
    });

    it("records nothing about somebody else's contact", () => {
      const contact = contactFacts({ isCaretaker: false });
      expect(
        reasonOf(can(actor, { action: 'CONTACT_EVENT_ADD', contact })),
      ).toBe('not_caretaker');
      expect(
        reasonOf(
          can(actor, {
            action: 'CONTACT_EVENT_CHANGE',
            contact,
            isAuthor: true,
          }),
        ),
      ).toBe('not_caretaker');
    });

    it('hands over a contact in their care, but not a Partner', () => {
      const handOver = (isCaretaker: boolean, isPartner: boolean) =>
        can(actor, {
          action: 'CONTACT_HAND_OVER',
          contact: contactFacts({ isCaretaker }),
          isPartner,
        });
      expect(ok(handOver(true, false))).toBe(true);
      expect(reasonOf(handOver(false, false))).toBe('not_caretaker');
      expect(reasonOf(handOver(true, true))).toBe('contact_is_partner');
    });

    it('does not manage the settings', () => {
      expect(reasonOf(can(actor, { action: 'MANAGE_CONTACT_SETTINGS' }))).toBe(
        'insufficient_role',
      );
    });
  });

  it('lets the Platinum reassign the contacts of a blocked Partner only', () => {
    const reassign = (actor: Actor, over: Partial<TargetFacts> = {}) =>
      can(actor, {
        action: 'CONTACT_REASSIGN',
        target: downlineTarget({ state: 'DEACTIVATED', ...over }),
      });
    for (const persona of ['PLATINUM', 'EMERALD', 'DIAMOND'] as const) {
      expect(ok(reassign(actorOf(persona)))).toBe(true);
      expect(reasonOf(reassign(actorOf(persona), { sameOrg: false }))).toBe(
        'not_in_scope',
      );
      expect(reasonOf(reassign(actorOf(persona), { state: 'ACTIVE' }))).toBe(
        'invalid_state',
      );
    }
    for (const persona of ['GENERAL', 'SILVER', 'ADMINISTRATOR'] as const) {
      expect(reasonOf(reassign(actorOf(persona)))).toBe('insufficient_role');
    }
    expect(ok(reassign(superAdmin, { sameOrg: false }))).toBe(true);
    expect(reasonOf(reassign(superAdmin, { removed: true }))).toBe(
      'target_removed',
    );
  });

  it('leaves the wording of e-mails to the SuperAdministrator', () => {
    const manage = (actor: Actor) => can(actor, { action: 'MANAGE_MESSAGES' });
    expect(ok(manage(superAdmin))).toBe(true);
    for (const persona of PARTNERS) {
      expect(reasonOf(manage(actorOf(persona)))).toBe('insufficient_role');
    }
  });

  it('gives the SuperAdministrator the history to read only', () => {
    const contact = contactFacts({ isCaretaker: false });
    expect(
      reasonOf(can(superAdmin, { action: 'CONTACT_EVENT_ADD', contact })),
    ).toBe('not_caretaker');
  });

  it('lets the SuperAdministrator use any record and the settings', () => {
    const contact = contactFacts({ isCaretaker: false, confirmed: true });
    for (const action of onContact) {
      expect(ok(can(superAdmin, { action, contact }))).toBe(true);
    }
    expect(ok(can(superAdmin, { action: 'MANAGE_CONTACT_SETTINGS' }))).toBe(
      true,
    );
  });

  it('gives the SuperAdministrator no contacts of their own', () => {
    expect(
      reasonOf(
        can(superAdmin, { action: 'CONTACT_CREATE', rulesAccepted: true }),
      ),
    ).toBe('role_not_assignable');
  });

  it('leaves nothing to do with an anonymized record', () => {
    const contact = contactFacts({ anonymized: true });
    for (const action of onContact) {
      expect(reasonOf(can(superAdmin, { action, contact }))).toBe(
        'contact_anonymized',
      );
    }
  });

  it('needs an activated account', () => {
    expect(
      reasonOf(
        can(actorOf('SILVER', 'PENDING_ACTIVATION'), {
          action: 'CONTACT_CREATE',
          rulesAccepted: true,
        }),
      ),
    ).toBe('actor_not_active');
  });
});
