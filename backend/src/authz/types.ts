import type { AccountState, Role } from '../db/schema/enums.js';

/**
 * Who is acting. SuperAdministrators have no row in an organization schema
 * and no qualification (`role: null`, `isSuperAdmin: true`). "Jest
 * Administratorem" is a flag independent of the qualification (decision 122).
 */
export interface Actor {
  accountId: string;
  role: Role | null;
  isAdministrator: boolean;
  isSuperAdmin: boolean;
  state: AccountState;
}

/**
 * Facts about the relation between the actor and the account an action is
 * aimed at. The engine never touches the database: a loader computes these
 * facts (recursive queries over the sponsor tree) and passes them in.
 */
export interface TargetFacts {
  role: Role;
  /** The target has the Administrator flag (decision 122). */
  isAdministrator: boolean;
  state: AccountState;
  /** Removed from the structure (decision 72); nothing may act on it. */
  removed: boolean;
  isSelf: boolean;
  /** The target lives in the actor's own organization schema. */
  sameOrg: boolean;
  /** The actor is strictly above the target in the sponsor chain of that organization. */
  actorIsAncestor: boolean;
  /** The target is the Platinum at the root of its organization. */
  isOrgRoot: boolean;
  /** For an organization root: the actor stands in the line above that organization. */
  actorIsAboveOrg: boolean;
  /** The holder has completed the profile (names, phone, consents); activation needs it (decision 95). */
  profileCompleted: boolean;
  /** Imported account whose holder has not set a password yet (decision 96). */
  awaitingSetup: boolean;
  /** Two-factor authentication is on (decision 124). */
  secondFactorEnabled: boolean;
}

/** Facts about a Contact or Customer (decisions 134-150). */
export interface ContactFacts {
  /** The actor is the Partner who works with the person. */
  isCaretaker: boolean;
  /** The person confirmed their e-mail (decision 136). */
  confirmed: boolean;
  anonymized: boolean;
}

/** The sponsor named in an invitation. */
export interface InviteRecommenderFacts {
  /** The actor is the recommender or stands above them in the same organization. */
  actorIsAncestorOrSelf: boolean;
  state: AccountState;
  removed: boolean;
}

/** The new sponsor in a change of sponsor. */
export interface NewRecommenderFacts extends InviteRecommenderFacts {
  /** The new sponsor lives in the same organization schema as the target. */
  sameOrgAsTarget: boolean;
  /** The new sponsor is the target or somebody in the target's downline. */
  isTargetOrInTargetSubtree: boolean;
}

export type Action =
  | 'INVITE'
  | 'INVITE_PLATINUM'
  | 'ACTIVATE'
  | 'DEACTIVATE'
  | 'CHANGE_ROLE'
  | 'SET_ADMINISTRATOR'
  | 'CHANGE_STATUS'
  | 'PROMOTE'
  | 'CHANGE_RECOMMENDER'
  | 'REMOVE_FROM_STRUCTURE'
  | 'SEND_ORG_MAILING'
  | 'VIEW_AUDIT'
  | 'VIEW_STRUCTURE'
  | 'UPDATE_ACCOUNT'
  | 'CHANGE_PARTNER_NUMBER'
  | 'REVOKE_INVITATION'
  | 'UPDATE_OWN_PROFILE'
  | 'IMPORT_STRUCTURE'
  | 'MANAGE_IMPORT_WAITING'
  | 'SEND_ACCOUNT_SETUP'
  | 'CHANGE_ACCOUNT_EMAIL'
  | 'RESET_SECOND_FACTOR'
  | 'CONTACT_CREATE'
  | 'CONTACT_VIEW'
  | 'CONTACT_UPDATE'
  | 'CONTACT_DELETE'
  | 'CONTACT_EVENT_ADD'
  | 'CONTACT_EVENT_CHANGE'
  | 'CONTACT_HAND_OVER'
  | 'CONTACT_REASSIGN'
  | 'MANAGE_CONTACT_SETTINGS'
  | 'MANAGE_MESSAGES';

export type Request =
  | { action: 'INVITE'; recommender: InviteRecommenderFacts }
  | { action: 'INVITE_PLATINUM' }
  | {
      action:
        | 'ACTIVATE'
        | 'DEACTIVATE'
        | 'CHANGE_STATUS'
        | 'PROMOTE'
        | 'REMOVE_FROM_STRUCTURE'
        | 'VIEW_AUDIT'
        | 'UPDATE_ACCOUNT'
        | 'CHANGE_PARTNER_NUMBER'
        | 'SEND_ACCOUNT_SETUP'
        | 'CHANGE_ACCOUNT_EMAIL'
        | 'RESET_SECOND_FACTOR';
      target: TargetFacts;
    }
  | { action: 'CHANGE_ROLE'; target: TargetFacts; newRole: Role }
  | { action: 'SET_ADMINISTRATOR'; target: TargetFacts; value: boolean }
  | {
      action: 'CHANGE_RECOMMENDER';
      target: TargetFacts;
      newRecommender: NewRecommenderFacts;
    }
  | { action: 'SEND_ORG_MAILING' }
  // Adding a person to the records, by hand or through the own QR form.
  | { action: 'CONTACT_CREATE'; rulesAccepted: boolean }
  | {
      action: 'CONTACT_VIEW' | 'CONTACT_UPDATE' | 'CONTACT_DELETE';
      contact: ContactFacts;
    }
  // Events of a contact (decision 160): added by the care Partner, changed
  // only by the Partner who recorded them.
  | { action: 'CONTACT_EVENT_ADD'; contact: ContactFacts }
  | {
      action: 'CONTACT_EVENT_CHANGE';
      contact: ContactFacts;
      isAuthor: boolean;
    }
  // The care Partner passes a Contact or Customer on (decision 141).
  | {
      action: 'CONTACT_HAND_OVER';
      contact: ContactFacts;
      /** Somebody with an account is no longer handed over. */
      isPartner: boolean;
    }
  // The contacts of a blocked care Partner; `target` is that Partner.
  | { action: 'CONTACT_REASSIGN'; target: TargetFacts }
  // Data controller, consent texts, catalog of interests.
  | { action: 'MANAGE_CONTACT_SETTINGS' }
  // The wording of every e-mail of the application (decision 146).
  | { action: 'MANAGE_MESSAGES' }
  | { action: 'VIEW_STRUCTURE' }
  // The actor is the account that created the invitation.
  | { action: 'REVOKE_INVITATION'; isInviter: boolean }
  // `profileCompleted`: the owner already completed the profile (decision 117).
  | { action: 'UPDATE_OWN_PROFILE'; profileCompleted: boolean }
  // The account the imported people go under when their sponsor is unknown (decision 96).
  | { action: 'IMPORT_STRUCTURE'; anchor: InviteRecommenderFacts }
  // The people of an import waiting for an invitation, who belong to this
  // anchor (decision 101): the link, the list and discarding.
  | { action: 'MANAGE_IMPORT_WAITING'; anchor: InviteRecommenderFacts };

/** Machine-readable denial reasons; the frontend maps them to texts. */
export type DenyReason =
  | 'actor_not_active'
  | 'insufficient_role'
  | 'not_in_scope'
  | 'self'
  | 'target_removed'
  | 'invalid_state'
  | 'role_not_assignable'
  | 'use_promote'
  | 'already_platinum'
  | 'root_locked'
  | 'other_org'
  | 'cycle'
  | 'recommender_not_active'
  | 'recommender_removed'
  | 'profile_incomplete'
  // The completed profile of an account awaiting activation is read-only (decision 117).
  | 'profile_locked'
  // Contacts (decisions 141, 142 and 148).
  | 'rules_not_accepted'
  | 'not_caretaker'
  | 'contact_confirmed'
  | 'contact_anonymized'
  | 'not_event_author'
  | 'contact_is_partner';

export type Decision =
  { allowed: true } | { allowed: false; reason: DenyReason };
