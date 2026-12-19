"use client";

import { useTranslations } from "next-intl";
import { ApiError } from "./graphql/errors";

/** The form field an API error points at (`extensions.field`), or null. */
export function errorField(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const field = error.details.field;
  return typeof field === "string" ? field : null;
}

/** Turns an error from the API into text in the current language. */
export function useApiErrorText() {
  const t = useTranslations("errors");
  const tf = useTranslations("fields");
  const tr = useTranslations("reasons");
  return (error: unknown): string => {
    if (!(error instanceof ApiError)) return t("UNKNOWN");
    const field = errorField(error);
    if (error.code === "VALIDATION_FAILED" && field && tf.has(field)) {
      return t("VALIDATION_FIELD", { field: tf(field) });
    }
    // A refusal by the permission engine says why.
    const reason = error.details.reason;
    if (error.code === "FORBIDDEN" && typeof reason === "string" && tr.has(reason)) {
      return tr(reason);
    }
    return t.has(error.code)
      ? t(error.code, {
          line: String(error.details.line ?? ""),
          attemptsLeft: String(error.details.attemptsLeft ?? ""),
          seconds: String(error.details.retryAfterSeconds ?? ""),
        })
      : t("UNKNOWN");
  };
}
