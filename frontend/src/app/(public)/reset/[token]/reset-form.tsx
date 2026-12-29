"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { FormField } from "@/components/form-field";
import { PasswordRulesHint } from "@/components/password-rules-hint";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import { RESET_PASSWORD_MUTATION } from "@/lib/graphql/operations";
import { errorField, useApiErrorText } from "@/lib/use-api-error";

export function ResetForm({ token, email }: { token: string; email: string }) {
  const t = useTranslations("reset");
  const tf = useTranslations("fields");
  const errorText = useApiErrorText();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const passwordConfirmation = String(form.get("passwordConfirmation") ?? "");
    if (password !== passwordConfirmation) {
      setErrors({ passwordConfirmation: t("mismatch") });
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      await gql(RESET_PASSWORD_MUTATION, { token, password, passwordConfirmation });
      setDone(true);
    } catch (e) {
      setErrors({ [errorField(e) ?? "form"]: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <Callout>{t("done")}</Callout>
        <Button nativeButton={false} render={<Link href="/login" />}>
          {t("signIn")}
        </Button>
      </div>
    );
  }

  const invalid = (name: string) => (errors[name] ? true : undefined);

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {/* Lets a password manager file the new password under the account. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <FormField
        id="password"
        label={tf("password")}
        error={errors.password}
        labelAddon={<PasswordRulesHint />}
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          aria-invalid={invalid("password")}
        />
      </FormField>
      <FormField
        id="passwordConfirmation"
        label={tf("passwordConfirmation")}
        error={errors.passwordConfirmation}
      >
        <Input
          id="passwordConfirmation"
          name="passwordConfirmation"
          type="password"
          autoComplete="new-password"
          required
          aria-invalid={invalid("passwordConfirmation")}
        />
      </FormField>
      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <Button type="submit" loading={busy}>
        {t("submit")}
      </Button>
    </form>
  );
}
