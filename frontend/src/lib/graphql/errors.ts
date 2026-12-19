/** Codes returned by the API (backend `ErrorCode`) plus two client-side ones. */
export const API_ERROR_CODES = [
  "UNAUTHENTICATED",
  "INVALID_CREDENTIALS",
  "ACCOUNT_DEACTIVATED",
  "TOO_MANY_ATTEMPTS",
  "VALIDATION_FAILED",
  "FORBIDDEN",
  "INVITATION_INVALID",
  "EMAIL_TAKEN",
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
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number] | "NETWORK" | "UNKNOWN";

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
  return API_ERROR_CODES.find((code) => code === value) ?? "UNKNOWN";
}
