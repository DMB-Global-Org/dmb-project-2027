"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CountrySelect } from "@/components/country-select";
import { EmailVerificationField } from "@/components/email-verification-field";
import { FormField } from "@/components/form-field";
import { PasswordRulesHint } from "@/components/password-rules-hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import {
  CONFIRM_REGISTRATION_EMAIL_CODE_MUTATION,
  REGISTER_MUTATION,
  SEND_REGISTRATION_EMAIL_CODE_MUTATION,
} from "@/lib/graphql/operations";
import { errorField, useApiErrorText } from "@/lib/use-api-error";

export function RegisterForm({
  token,
  defaultEmail,
  countries,
  prefillNumber,
  prefillCountry,
  lockedNumber,
  lockedCountry,
}: {
  token: string;
  defaultEmail: string;
  /** Allowed countries of the Partner number, from the API (decision 92). */
  countries: string[];
  /** Typed by the Partner for a contact; can be corrected. */
  prefillNumber?: string | null;
  prefillCountry?: string | null;
  /** A link from the waiting room fixes the number and country (decision 101). */
  lockedNumber?: string | null;
  lockedCountry?: string | null;
}) {
  const t = useTranslations("register");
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
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "");

    if (!verifiedEmail) {
      setErrors({ email: tv("verifyFirst") });
      return;
    }

    if (value("password") !== value("passwordConfirmation")) {
      setErrors({ passwordConfirmation: t("mismatch") });
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      await gql(REGISTER_MUTATION, {
        input: {
          token,
          email: verifiedEmail,
          password: value("password"),
          passwordConfirmation: value("passwordConfirmation"),
          country: value("country") || undefined,
          partnerNumber: value("partnerNumber"),
        },
      });
      // The API logged us in: the profile is the first step.
      router.replace("/profile");
      router.refresh();
    } catch (e) {
      const field = errorField(e) ?? "form";
      setErrors({ [field]: errorText(e) });
      setBusy(false);
    }
  }

  const invalid = (name: string) => (errors[name] ? true : undefined);

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <EmailVerificationField
        token={token}
        defaultEmail={defaultEmail}
        sendMutation={SEND_REGISTRATION_EMAIL_CODE_MUTATION}
        confirmMutation={CONFIRM_REGISTRATION_EMAIL_CODE_MUTATION}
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
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <FormField id="country" label={tf("country")} error={errors.country}>
          <CountrySelect
            id="country"
            name="country"
            countries={countries}
            value={lockedCountry ?? prefillCountry}
            aria-invalid={invalid("country")}
          />
        </FormField>
        <FormField
          id="partnerNumber"
          label={tf("partnerNumber")}
          hint={lockedNumber ? t("lockedHint") : t("partnerNumberHint")}
          error={errors.partnerNumber}
        >
          <Input
            id="partnerNumber"
            name="partnerNumber"
            inputMode="numeric"
            defaultValue={lockedNumber ?? prefillNumber ?? undefined}
            readOnly={Boolean(lockedNumber)}
            required
            aria-invalid={invalid("partnerNumber")}
          />
        </FormField>
      </div>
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
