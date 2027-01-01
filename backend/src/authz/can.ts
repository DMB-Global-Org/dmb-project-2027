import type { AccountState, Role } from '../db/schema/enums.js';
import { isAccessRole, isPlatinumLevel } from './roles.js';
import type {
  Actor,
  ContactFacts,
  Decision,
  DenyReason,
  InviteRecommenderFacts,
  Request,
  TargetFacts,
} from './types.js';

const ALLOW: Decision = { allowed: true };
const deny = (reason: DenyReason): Decision => ({ allowed: false, reason });

/**
 * The permission engine: a pure function from "who" and "what" to a decision.
 * Every resolver asks it; nothing else decides who may do what. The matrix it
 * encodes is the table "Uprawnienia według ról" in docs/pl/specyfikacja.md and
 * each cell of that table has a test in can.spec.ts.
 *
 * Scope by role (the table's "in own organization" / "in own downline"):
 * - ordinary qualifications (GENERAL to SILVER): no administrative actions;
 *   they only invite and change sponsors inside their own downline;
 * - PLATINUM: everything inside their own organization;
 * - the Administrator flag (any qualification): everything inside their own
 *   downline (decision 122);
 * - SuperAdministrator: everywhere.
 * Scopes add up: a Platinum with the flag has both.
 *
 * Contacts are different (decision 142): no role or scope opens them, only
 * being the person's care Partner, or being the SuperAdministrator.
 */
export function can(actor: Actor, request: Request): Decision {
  if (request.action === 'UPDATE_OWN_PROFILE') {
    // The owner completes the profile while the account awaits activation;
    // once complete it waits for the approval unchanged (decision 117) and
    // is editable again after the activation.
    if (actor.state === 'PENDING_ACTIVATION') {
      return request.profileCompleted ? deny('profile_locked') : ALLOW;
    }
    return actor.state === 'ACTIVE' ? ALLOW : deny('actor_not_active');
  }

  // Every other action is operational and needs an activated account.
  if (actor.state !== 'ACTIVE') return deny('actor_not_active');

  switch (request.action) {
    case 'INVITE':
      // The sponsor must be activated (decision 73), or pending for a
      // SuperAdministrator (decision 112).
      return canPlaceUnder(actor, request.recommender);
    case 'IMPORT_STRUCTURE':
      // Importing creates accounts under the anchor, like an invitation with
      // that sponsor: anybody active, in their own downline (decision 96).
      return canPlaceUnder(actor, request.anchor);
    case 'MANAGE_IMPORT_WAITING':
      // Whoever may import under the anchor handles the people waiting
      // from that import (decision 101).
      return canPlaceUnder(actor, request.anchor);
    case 'SEND_ACCOUNT_SETUP':
      return canSendAccountSetup(actor, request.target);
    case 'CHANGE_ACCOUNT_EMAIL':
      return canChangeAccountEmail(actor, request.target);
    case 'RESET_SECOND_FACTOR':
      return canResetSecondFactor(actor, request.target);
    case 'INVITE_PLATINUM':
      return isSuperAdmin(actor) ? ALLOW : deny('insufficient_role');
    case 'ACTIVATE':
      return canSetActivation(actor, request.target, 'activate');
    case 'DEACTIVATE':
      return canSetActivation(actor, request.target, 'deactivate');
    case 'CHANGE_STATUS':
      return canChangeStatus(actor, request.target);
    case 'CHANGE_ROLE':
      return canChangeRole(actor, request.target, request.newRole);
    case 'SET_ADMINISTRATOR':
      return canSetAdministrator(actor, request.target, request.value);
    case 'PROMOTE':
      return canPromote(actor, request.target);
    case 'CHANGE_RECOMMENDER':
      return canChangeRecommender(actor, request);
    case 'REMOVE_FROM_STRUCTURE':
      return canRemove(actor, request.target);
    case 'SEND_ORG_MAILING':
      return isPlatinum(actor) || actor.isAdministrator || actor.isSuperAdmin
        ? ALLOW
        : deny('insufficient_role');
    case 'VIEW_AUDIT':
      return canViewAudit(actor, request.target);
    case 'VIEW_STRUCTURE':
      // Everybody who may operate sees the structure below them; what is
      // visible is decided by the query (downline), not by the role.
      return ALLOW;
    case 'UPDATE_ACCOUNT':
      return canUpdateAccount(actor, request.target);
    case 'CHANGE_PARTNER_NUMBER':
      return canChangePartnerNumber(actor, request.target);
    case 'REVOKE_INVITATION':
      return request.isInviter || isSuperAdmin(actor)
        ? ALLOW
        : deny('not_in_scope');
    case 'CONTACT_CREATE':
      // A system account cannot be anybody's care Partner.
      if (isSuperAdmin(actor)) return deny('role_not_assignable');
      return request.rulesAccepted ? ALLOW : deny('rules_not_accepted');
    case 'CONTACT_VIEW':
    case 'CONTACT_UPDATE':
      return canUseContact(actor, request.contact);
    case 'CONTACT_DELETE':
      return canDeleteContact(actor, request.contact);
    case 'CONTACT_EVENT_ADD':
      return canRecordEvent(request.contact);
    case 'CONTACT_EVENT_CHANGE': {
      const decision = canRecordEvent(request.contact);
      if (!decision.allowed) return decision;
      return request.isAuthor ? ALLOW : deny('not_event_author');
    }
    case 'CONTACT_HAND_OVER': {
      const decision = canRecordEvent(request.contact);
      if (!decision.allowed) return decision;
      return request.isPartner ? deny('contact_is_partner') : ALLOW;
    }
    case 'CONTACT_REASSIGN':
      return canReassignContacts(actor, request.target);
    case 'MANAGE_CONTACT_SETTINGS':
    case 'MANAGE_MESSAGES':
      return isSuperAdmin(actor) ? ALLOW : deny('insufficient_role');
  }
}

function canUseContact(actor: Actor, contact: ContactFacts): Decision {
  if (contact.anonymized) return deny('contact_anonymized');
  return contact.isCaretaker || isSuperAdmin(actor)
    ? ALLOW
    : deny('not_caretaker');
}

/** What only the care Partner themselves may do; a SuperAdministrator only reads. */
function canRecordEvent(contact: ContactFacts): Decision {
  if (contact.anonymized) return deny('contact_anonymized');
  return contact.isCaretaker ? ALLOW : deny('not_caretaker');
}

/** The Platinum of a blocked care Partner, or a SuperAdministrator (decision 141). */
function canReassignContacts(actor: Actor, target: TargetFacts): Decision {
  if (target.removed) return deny('target_removed');
  if (!isSuperAdmin(actor)) {
    if (!isPlatinum(actor)) return deny('insufficient_role');
    if (!target.sameOrg) return deny('not_in_scope');
  }
  return target.state === 'DEACTIVATED' ? ALLOW : deny('invalid_state');
}

/**
 * The care Partner may delete only an entry nobody confirmed; a confirmed
 * record is deleted by the person or the SuperAdministrator (decision 141).
 */
function canDeleteContact(actor: Actor, contact: ContactFacts): Decision {
  const decision = canUseContact(actor, contact);
  if (!decision.allowed) return decision;
  return contact.confirmed && !isSuperAdmin(actor)
    ? deny('contact_confirmed')
    : ALLOW;
}

function isSuperAdmin(actor: Actor): boolean {
  return actor.isSuperAdmin;
}

function isPlatinum(actor: Actor): boolean {
  return isPlatinumLevel(actor.role);
}

/** Administrator, Platinum or SuperAdministrator: someone with administrative scope. */
function hasAdminScope(actor: Actor): boolean {
  return actor.isSuperAdmin || actor.isAdministrator || isPlatinum(actor);
}

/**
 * May the actor manage the root of an organization from above it? Not a
 * Platinum as such: only the Administrator flag (or SuperAdministrator) gives
 * that, and only for activation and account data (decisions 55 and 95).
 */
function aboveOrgAsAdministrator(actor: Actor, target: TargetFacts): boolean {
  return (
    actor.isSuperAdmin || (actor.isAdministrator && target.actorIsAboveOrg)
  );
}

/** Is the target inside the actor's administrative scope? (Self is handled by callers.) */
function inAdminScope(actor: Actor, target: TargetFacts): boolean {
  if (actor.isSuperAdmin) return true;
  if (isPlatinum(actor) && target.sameOrg) return true;
  return actor.isAdministrator && target.actorIsAncestor;
}

function scopeDenial(actor: Actor): Decision {
  return deny(hasAdminScope(actor) ? 'not_in_scope' : 'insufficient_role');
}

/** Checks shared by every administrative action on one account. */
function commonTargetChecks(target: TargetFacts): Decision | null {
  if (target.isSelf) return deny('self');
  if (target.removed) return deny('target_removed');
  return null;
}

/**
 * May people be put under this account? It must be activated; a
 * SuperAdministrator may also use one that awaits activation (decision 110).
 */
function mayReceive(actor: Actor, state: AccountState): boolean {
  return (
    state === 'ACTIVE' ||
    (isSuperAdmin(actor) && state === 'PENDING_ACTIVATION')
  );
}

function canPlaceUnder(
  actor: Actor,
  recommender: InviteRecommenderFacts,
): Decision {
  if (recommender.removed) return deny('recommender_removed');
  if (!mayReceive(actor, recommender.state))
    return deny('recommender_not_active');
  if (isSuperAdmin(actor)) return ALLOW;
  return recommender.actorIsAncestorOrSelf ? ALLOW : deny('not_in_scope');
}

function canSetActivation(
  actor: Actor,
  target: TargetFacts,
  change: 'activate' | 'deactivate',
): Decision {
  const common = commonTargetChecks(target);
  if (common) return common;

  if (target.isOrgRoot) {
    // The root of an organization cannot be managed from inside it: only
    // SuperAdministrators and Administrators above the organization.
    if (!aboveOrgAsAdministrator(actor, target)) return scopeDenial(actor);
  } else if (!inAdminScope(actor, target)) {
    return scopeDenial(actor);
  }

  const validState =
    change === 'activate'
      ? target.state !== 'ACTIVE'
      : target.state !== 'DEACTIVATED';
  if (!validState) return deny('invalid_state');
  // Activation only after the holder completed the profile and accepted the
  // consents (decision 95). Unblocking needs no profile: without one the account
  // goes back to pending, so the holder can log in and complete it (decision 106).
  if (
    change === 'activate' &&
    target.state !== 'DEACTIVATED' &&
    !target.profileCompleted
  ) {
    return deny('profile_incomplete');
  }
  return ALLOW;
}

/**
 * The link that lets the holder of an imported account set a password
 * (decision 96): anybody active may send it to their own downline, like an
 * invitation; Platinum, Administrator and SuperAdministrator within their scope.
 */
function canSendAccountSetup(actor: Actor, target: TargetFacts): Decision {
  const common = commonTargetChecks(target);
  if (common) return common;
  if (!target.awaitingSetup || target.state === 'DEACTIVATED') {
    return deny('invalid_state');
  }
  if (isSuperAdmin(actor) || target.actorIsAncestor) return ALLOW;
  return inAdminScope(actor, target) ? ALLOW : deny('not_in_scope');
}

/**
 * Turning somebody else's 2FA off (decision 124): the same people who may send
 * the link to set a password, once there is something to turn off.
 */
function canResetSecondFactor(actor: Actor, target: TargetFacts): Decision {
  const common = commonTargetChecks(target);
  if (common) return common;
  if (!target.secondFactorEnabled) return deny('invalid_state');
  if (isSuperAdmin(actor) || target.actorIsAncestor) return ALLOW;
  return inAdminScope(actor, target) ? ALLOW : deny('not_in_scope');
}

/**
 * The e-mail of an account whose holder has not set a password yet (decision
 * 108). The same people as for name and phone, and deliberately fewer than may
 * send the link: whoever could do both could send the link to themselves.
 */
function canChangeAccountEmail(actor: Actor, target: TargetFacts): Decision {
  const decision = canUpdateAccount(actor, target);
  if (!decision.allowed) return decision;
  return target.awaitingSetup ? ALLOW : deny('invalid_state');
}

/** Name and phone of somebody else's account (decision 85). */
function canUpdateAccount(actor: Actor, target: TargetFacts): Decision {
  const common = commonTargetChecks(target);
  if (common) return common;
  if (target.isOrgRoot) {
    // Like activation: the root is managed from above the organization.
    return aboveOrgAsAdministrator(actor, target) ? ALLOW : scopeDenial(actor);
  }
  return inAdminScope(actor, target) ? ALLOW : scopeDenial(actor);
}

/** The Partner number is unique and stays reserved: only a SuperAdministrator edits it. */
function canChangePartnerNumber(actor: Actor, target: TargetFacts): Decision {
  const common = commonTargetChecks(target);
  if (common) return common;
  return isSuperAdmin(actor) ? ALLOW : deny('insufficient_role');
}

function canChangeStatus(actor: Actor, target: TargetFacts): Decision {
  const common = commonTargetChecks(target);
  if (common) return common;

  if (target.isOrgRoot) {
    // Status of a Platinum: Platinum or Administrator above the organization,
    // or SuperAdministrator (they see the account, not the organization).
    const allowed =
      isSuperAdmin(actor) ||
      ((isPlatinum(actor) || actor.isAdministrator) && target.actorIsAboveOrg);
    return allowed ? ALLOW : scopeDenial(actor);
  }
  return inAdminScope(actor, target) ? ALLOW : scopeDenial(actor);
}

function canChangeRole(
  actor: Actor,
  target: TargetFacts,
  newRole: Role,
): Decision {
  const common = commonTargetChecks(target);
  if (common) return common;

  // Becoming Platinum detaches an organization: only through PROMOTE.
  if (newRole === 'PLATINUM' && !target.isOrgRoot) return deny('use_promote');

  // The head of an organization is Platinum, Emerald or Diamond (decision
  // 123): changing between them keeps the same organization (nothing is
  // detached) and is done by the same people as the status of a Platinum
  // (decision 55). Nobody goes below Platinum (decision 64).
  if (target.isOrgRoot || isPlatinumLevel(target.role)) {
    const allowed =
      isSuperAdmin(actor) ||
      ((isPlatinum(actor) || actor.isAdministrator) && target.actorIsAboveOrg);
    if (!allowed) return scopeDenial(actor);
    return isPlatinumLevel(newRole) ? ALLOW : deny('root_locked');
  }

  // Emerald and Diamond belong to heads of organizations only.
  if (!isAccessRole(newRole)) return deny('role_not_assignable');
  return inAdminScope(actor, target) ? ALLOW : scopeDenial(actor);
}

/**
 * The "Jest Administratorem" flag (decision 122): the SuperAdministrator sets
 * it anywhere, a Platinum on any other account of their own organization.
 * The flag of a Platinum (the organization root) is set only by the
 * SuperAdministrator; nobody sets their own; an Administrator does not pass
 * it on (decision 81).
 */
function canSetAdministrator(
  actor: Actor,
  target: TargetFacts,
  value: boolean,
): Decision {
  const common = commonTargetChecks(target);
  if (common) return common;
  if (target.isAdministrator === value) return deny('invalid_state');
  if (isSuperAdmin(actor)) return ALLOW;
  if (!isPlatinum(actor)) return deny('role_not_assignable');
  if (!target.sameOrg) return deny('not_in_scope');
  return target.isOrgRoot ? deny('root_locked') : ALLOW;
}

function canPromote(actor: Actor, target: TargetFacts): Decision {
  const common = commonTargetChecks(target);
  if (common) return common;
  if (target.isOrgRoot || isPlatinumLevel(target.role)) {
    return deny('already_platinum');
  }
  if (!inAdminScope(actor, target)) return scopeDenial(actor);
  // Only an activated person with an access role can head a new organization.
  if (target.state !== 'ACTIVE' || !isAccessRole(target.role)) {
    return deny('invalid_state');
  }
  return ALLOW;
}

function canRemove(actor: Actor, target: TargetFacts): Decision {
  const common = commonTargetChecks(target);
  if (common) return common;
  // The root of an organization cannot be removed from it.
  if (target.isOrgRoot) return deny('root_locked');
  return inAdminScope(actor, target) ? ALLOW : scopeDenial(actor);
}

function canChangeRecommender(
  actor: Actor,
  request: Extract<Request, { action: 'CHANGE_RECOMMENDER' }>,
): Decision {
  const { target, newRecommender } = request;
  const common = commonTargetChecks(target);
  if (common) return common;
  // Organization roots are not moved: their sponsor lives outside the organization.
  if (target.isOrgRoot) return deny('root_locked');

  // Any partner may rearrange their own downline, whatever their role
  // (decision 71): they must stand above the moved person and above or at
  // the new sponsor. SuperAdministrators are not bound by the sponsor chain.
  if (!isSuperAdmin(actor)) {
    if (!target.actorIsAncestor) return deny('not_in_scope');
    if (!newRecommender.actorIsAncestorOrSelf) return deny('not_in_scope');
  }

  if (!newRecommender.sameOrgAsTarget) return deny('other_org');
  if (newRecommender.removed) return deny('recommender_removed');
  // Activated (decision 86), or pending for a SuperAdministrator (decision 110).
  if (!mayReceive(actor, newRecommender.state))
    return deny('recommender_not_active');
  if (newRecommender.isTargetOrInTargetSubtree) return deny('cycle');
  return ALLOW;
}

function canViewAudit(actor: Actor, target: TargetFacts): Decision {
  if (!hasAdminScope(actor)) return deny('insufficient_role');
  return inAdminScope(actor, target) ? ALLOW : deny('not_in_scope');
}
