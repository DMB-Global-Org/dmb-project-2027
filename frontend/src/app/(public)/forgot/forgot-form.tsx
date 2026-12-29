"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import { REQUEST_PASSWORD_RESET_MUTATION } from "@/lib/graphql/operations";
import { useApiErrorText } from "@/lib/use-api-error";

export function ForgotForm() {
  const t = useTranslations("forgot");
  const tf = useTranslations("fields");
  const errorText = useApiErrorText();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    setBusy(true);
    setError(null);
    try {
      await gql(REQUEST_PASSWORD_RESET_MUTATION, { email });
      setSent(true);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {sent ? (
        // The same text whether or not the address has an account.
        <Callout>{t("sent")}</Callout>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <FormField id="email" label={tf("email")} error={error}>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              aria-invalid={error ? true : undefined}
            />
          </FormField>
          <Button type="submit" loading={busy}>
            {t("submit")}
          </Button>
        </form>
      )}
      <Link href="/login" className="self-center text-sm text-muted-foreground underline underline-offset-4">
        {t("back")}
      </Link>
    </div>
  );
}
