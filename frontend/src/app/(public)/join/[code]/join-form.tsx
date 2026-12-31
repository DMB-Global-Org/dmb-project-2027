"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FormField } from "@/components/form-field";
import { PhoneInput } from "@/components/phone-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import { ApiError } from "@/lib/graphql/errors";
import {
  SUBMIT_CONTACT_FORM_MUTATION,
  SUBMIT_GUEST_FORM_MUTATION,
} from "@/lib/graphql/operations";
import type { PublicContactForm } from "@/lib/graphql/types";
import { errorField, useApiErrorText } from "@/lib/use-api-error";

const INPUTS = [
  { name: "firstName", type: "text", autoComplete: "given-name" },
  { name: "lastName", type: "text", autoComplete: "family-name" },
  { name: "email", type: "email", autoComplete: "email" },
] as const;


type Check = "ageConfirmed" | "accepted" | "marketingEmail" | "marketingPartner";

export function JoinForm({
  code,
  form,
  onDone,
}: {
  /** The Partner's QR code; none on the Partner's own phone (guest mode). */
  code?: string;
  form: PublicContactForm;
  onDone?: () => void;
}) {
  const t = useTranslations("join");
  const tf = useTranslations("fields");
  const tk = useTranslations("contactSettings.kinds");
  const locale = useLocale();
  const errorText = useApiErrorText();
  const router = useRouter();
  const [checks, setChecks] = useState<Record<Check, boolean>>({
    ageConfirmed: false,
    accepted: false,
    marketingEmail: false,
    marketingPartner: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const textOf = (kind: string) => {
    const text = form.texts.find((x) => x.kind === kind);
    return text?.content.find((c) => c.locale === locale)?.text ?? "";
  };

  /** A field being corrected no longer shows its message. */
  const clear = (name: string) =>
    setErrors((shown) => {
      if (!shown[name]) return shown;
      const rest = { ...shown };
      delete rest[name];
      return rest;
    });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const required = ["firstName", "lastName", "email", "phone"].filter((name) => !value(name));
    const missing = Object.fromEntries(required.map((name) => [name, t("required")]));
    if (!checks.ageConfirmed) missing.ageConfirmed = t("required");
    if (!checks.accepted) missing.accepted = t("required");
    setErrors(missing);
    if (Object.keys(missing).length > 0) return;

    setBusy(true);
    try {
      await gql(code ? SUBMIT_CONTACT_FORM_MUTATION : SUBMIT_GUEST_FORM_MUTATION, {
        input: {
          ...(code ? { code } : {}),
          firstName: value("firstName"),
          lastName: value("lastName"),
          email: value("email"),
          phone: value("phone"),
          locale,
          ...checks,
          textIds: form.texts.map((x) => x.id),
        },
      });
      if (onDone) onDone();
      else setDone(true);
    } catch (e) {
      // The texts were replaced meanwhile: show the current ones.
      if (e instanceof ApiError && e.code === "TEXTS_CHANGED") router.refresh();
      setErrors({ [errorField(e) ?? "form"]: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <p role="status" className="text-sm">
        {t("done")}
      </p>
    );
  }

  const invalid = (name: string) => (errors[name] ? true : undefined);
  const check = (name: Check, label: string) => (
    <div className="flex flex-col gap-1">
      <label className="flex items-start gap-3 text-sm">
        <Checkbox
          className="mt-0.5"
          checked={checks[name]}
          aria-invalid={invalid(name)}
          onCheckedChange={(on) => {
            setChecks((c) => ({ ...c, [name]: on === true }));
            clear(name);
          }}
        />
        <span className="whitespace-pre-line">{label}</span>
      </label>
      {errors[name] && (
        <p role="alert" className="text-xs text-destructive">
          {errors[name]}
        </p>
      )}
    </div>
  );
  const full = (kind: "REGULATIONS" | "DATA_NOTICE") => (
    <details className="rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer font-medium">{tk(kind)}</summary>
      <p className="mt-2 whitespace-pre-line">{textOf(kind)}</p>
    </details>
  );
  const c = form.controller;

  return (
    <form
      onSubmit={submit}
      // Every text field, the phone number included, carries its error's name as id.
      onInput={(e) => clear((e.target as HTMLElement).id)}
      className="flex flex-col gap-4"
      noValidate
    >
      {INPUTS.map(({ name, type, autoComplete }) => (
        <FormField key={name} id={name} label={tf(name)} error={errors[name]}>
          <Input
            id={name}
            name={name}
            type={type}
            autoComplete={autoComplete}
            aria-invalid={invalid(name)}
          />
        </FormField>
      ))}
      <FormField id="phone" label={tf("phone")} error={errors.phone}>
        <PhoneInput id="phone" name="phone" aria-invalid={invalid("phone")} />
      </FormField>

      <p className="text-xs text-muted-foreground">
        {t("controller")}{" "}
        {[c.name, c.street, `${c.postalCode} ${c.city}`, c.country, c.registryNumber, c.email, c.phone]
          .filter(Boolean)
          .join(", ")}
      </p>
      {full("DATA_NOTICE")}
      {full("REGULATIONS")}
      {check("ageConfirmed", t("age"))}
      {check("accepted", t("accept"))}
      <p className="text-xs font-medium text-muted-foreground">{t("optional")}</p>
      {check("marketingEmail", textOf("MARKETING_EMAIL"))}
      {check("marketingPartner", textOf("MARKETING_PARTNER"))}

      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {t("submit")}
      </Button>
    </form>
  );
}
