"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { EmailVerificationField } from "@/components/email-verification-field";
import { FormField } from "@/components/form-field";
import { PasswordRulesHint } from "@/components/password-rules-hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import {
  COMPLETE_SETUP_MUTATION,
  CONFIRM_SETUP_EMAIL_CODE_MUTATION,
  SEND_SETUP_EMAIL_CODE_MUTATION,
} from "@/lib/graphql/operations";
import { errorField, useApiErrorText } from "@/lib/use-api-error";

export function SetupForm({ token, email }: { token: string; email: string }) {
  const t = useTranslations("setup");
  const tf = useTranslations("fields");
  const tv = useTranslations("emailVerification");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  // The address proved with a code; saving needs it (decision 116).
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!verifiedEmail) {
      setErrors({ email: tv("verifyFirst") });
      return;
    }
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
      await gql(COMPLETE_SETUP_MUTATION, { input: { token, email: verifiedEmail, password, passwordConfirmation } });
      // Logged in: completing the profile is the next step.
      router.replace("/profile");
      router.refresh();
    } catch (e) {
      setErrors({ [errorField(e) ?? "form"]: errorText(e) });
      setBusy(false);
    }
  }

  const invalid = (name: string) => (errors[name] ? true : undefined);

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <EmailVerificationField
        token={token}
        defaultEmail={email}
        sendMutation={SEND_SETUP_EMAIL_CODE_MUTATION}
        confirmMutation={CONFIRM_SETUP_EMAIL_CODE_MUTATION}
        onVerified={(address) => {
          setVerifiedEmail(address);
          setErrors((current) => ({ ...current, email: "" }));
        }}
        error={errors.email}
      />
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
          disabled={!verifiedEmail}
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
          disabled={!verifiedEmail}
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
      <Button type="submit" loading={busy} disabled={!verifiedEmail}>
        {t("submit")}
      </Button>
    </form>
  );
}
