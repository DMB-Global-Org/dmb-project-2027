import { GraphQLError } from 'graphql';

/**
 * Machine-readable error codes. The API returns codes, never user-facing
 * text: the frontend maps each code to a translated message (rule 10).
 */
export type ErrorCode =
  | 'UNAUTHENTICATED'
  | 'INVALID_CREDENTIALS'
  | 'ACCOUNT_DEACTIVATED'
  | 'TOO_MANY_ATTEMPTS'
  | 'VALIDATION_FAILED'
  // The permission engine said no; `reason` carries its DenyReason.
  | 'FORBIDDEN'
  // Unknown, or outside what the caller may see (the two look the same).
  | 'NOT_FOUND'
  // Unknown, expired, already used, or its inviter can no longer invite.
  | 'INVITATION_INVALID'
  | 'EMAIL_TAKEN'
  // A catalog item with this name exists already.
  | 'NAME_TAKEN'
  // Contacts (decisions 134-148): nobody is added before the data controller
  // is filled in; an e-mail names one person (`id` when it is the caller's
  // own contact); a known phone only asks for confirmation; a confirmed
  // address is the person's own to change.
  | 'CONTACTS_NOT_READY'
  | 'CONTACT_EXISTS'
  | 'CONTACT_IS_PARTNER'
  | 'HANDOVER_RECIPIENT'
  | 'PHONE_KNOWN'
  | 'EMAIL_LOCKED'
  // The public form behind a QR code: unknown, revoked or not ready; or its
  // texts were replaced while the person was reading them.
  | 'FORM_UNAVAILABLE'
  | 'TEXTS_CHANGED'
  | 'MESSAGE_PLACEHOLDERS'
  // An invitation for an address that already has an account (decision 119):
  // in the inviter's reach (it can be found in the structure) or not (nothing
  // more is said, so the answer does not reveal who or where).
  | 'INVITE_EMAIL_IN_STRUCTURE'
  | 'INVITE_EMAIL_REGISTERED'
  | 'PARTNER_NUMBER_TAKEN'
  // The country is outside the organization's SLOS/CLOS group (decision 92).
  | 'PARTNER_COUNTRY_NOT_ALLOWED'
  // An organizational mailing that would reach nobody.
  | 'NO_RECIPIENTS'
  // Not an Amway structure export, or one without the needed columns (decision 96).
  | 'IMPORT_FILE_INVALID'
  // A row's level does not fit the rows above it; `line` says which (decision 109).
  | 'IMPORT_LEVELS_INVALID'
  // Over the size or row limit of one import.
  | 'IMPORT_TOO_LARGE'
  // Unknown, expired, used or replaced link to set a password (decision 96).
  | 'SETUP_LINK_INVALID'
  // E-mail verification by a six-digit code (decision 116).
  | 'EMAIL_CODE_TOO_SOON' // `retryAfterSeconds`
  | 'EMAIL_CODE_LIMIT'
  | 'EMAIL_CODE_INVALID' // `attemptsLeft`
  | 'EMAIL_CODE_EXPIRED' // none, too old or too many wrong tries: ask for a new one
  | 'EMAIL_NOT_VERIFIED'
  // Two-factor authentication (decision 124).
  | 'SECOND_FACTOR_REQUIRED'
  | 'SECOND_FACTOR_INVALID' // `attemptsLeft` when an e-mailed code was tried
  | 'SECOND_FACTOR_EXPIRED' // the pending step is over: start again
  // Unknown, expired, used or replaced "forgot my password" link (decision 125).
  | 'PASSWORD_RESET_INVALID'
  // Passkeys (decision 126).
  | 'PASSKEY_FAILED'
  | 'PASSKEY_LIMIT'
  | 'PASSKEY_UNKNOWN'
  | 'EMAIL_CODE_REQUIRED'; // the code stays while there is no key to replace it

/** `details` (e.g. `{ field }` or `{ reason }`) ends up in `extensions` next to the code. */
export function appError(
  code: ErrorCode,
  details?: Record<string, string>,
): GraphQLError {
  return new GraphQLError(code, { extensions: { ...details, code } });
}
