/** Codes returned by the API (backend `ErrorCode`) plus three client-side ones. */
export const API_ERROR_CODES = [
  "UNAUTHENTICATED",
  "INVALID_CREDENTIALS",
  "ACCOUNT_DEACTIVATED",
  "TOO_MANY_ATTEMPTS",
  "VALIDATION_FAILED",
  "FORBIDDEN",
  "INVITATION_INVALID",
  "EMAIL_TAKEN",
  "NAME_TAKEN",
  "CONTACTS_NOT_READY",
  "CONTACT_EXISTS",
  "CONTACT_IS_PARTNER",
  "HANDOVER_RECIPIENT",
  "PHONE_KNOWN",
  "EMAIL_LOCKED",
  "FORM_UNAVAILABLE",
  "TEXTS_CHANGED",
  "MESSAGE_PLACEHOLDERS",
  "INVITE_EMAIL_IN_STRUCTURE",
  "INVITE_EMAIL_REGISTERED",
  "PARTNER_NUMBER_TAKEN",
  "PARTNER_COUNTRY_NOT_ALLOWED",
  "NOT_FOUND",
  "NO_RECIPIENTS",
  "IMPORT_FILE_INVALID",
  "IMPORT_LEVELS_INVALID",
  "IMPORT_TOO_LARGE",
  "SETUP_LINK_INVALID",
  "EMAIL_CODE_TOO_SOON",
  "EMAIL_CODE_LIMIT",
  "EMAIL_CODE_INVALID",
  "EMAIL_CODE_EXPIRED",
  "EMAIL_NOT_VERIFIED",
  "SECOND_FACTOR_REQUIRED",
  "SECOND_FACTOR_INVALID",
  "SECOND_FACTOR_EXPIRED",
  "PASSWORD_RESET_INVALID",
  "PASSKEY_FAILED",
  "PASSKEY_LIMIT",
  "PASSKEY_UNKNOWN",
  "EMAIL_CODE_REQUIRED",
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number] | "NETWORK" // the browser could not reach the app at all (no connection)
  | "SERVER_ERROR" // the server answered with an error or could not be reached
  | "UNKNOWN";

/** An error from the GraphQL API. `code` is translated via `errors.<code>`. */
export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    /** e.g. `{ field }` for VALIDATION_FAILED, `{ reason }` for FORBIDDEN. */
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
    this.name = "ApiError";
  }
}

export function toApiErrorCode(value: unknown): ApiErrorCode {
  // The backend's own failures (a bug, a rejected query) are the server's fault.
  if (value === "INTERNAL_SERVER_ERROR" || value === "GRAPHQL_VALIDATION_FAILED") {
    return "SERVER_ERROR";
  }
  return API_ERROR_CODES.find((code) => code === value) ?? "UNKNOWN";
}
