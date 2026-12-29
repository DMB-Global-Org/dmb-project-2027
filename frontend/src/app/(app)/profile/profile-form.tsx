"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PhoneInput } from "@/components/phone-input";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import { UPDATE_PROFILE_MUTATION } from "@/lib/graphql/operations";
import type { MyProfile } from "@/lib/graphql/types";
import { errorField, useApiErrorText } from "@/lib/use-api-error";

export function ProfileForm({ profile }: { profile: MyProfile }) {
  const t = useTranslations("profile");
  const tf = useTranslations("fields");
  const tev = useTranslations("emailVerification");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  // A completed profile waits for the activation unchanged (decision 117);
  // an active account edits it freely.
  const locked = profile.state === "PENDING_ACTIVATION" && Boolean(profile.profileCompletedAt);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    setBusy(true);
    setErrors({});
    try {
      await gql(UPDATE_PROFILE_MUTATION, {
        input: {
          firstName: value("firstName") || undefined,
          lastName: value("lastName") || undefined,
          phone: value("phone") || undefined,
        },
      });
      toast.success(t("saved"));
      router.refresh();
    } catch (e) {
      setErrors({ [errorField(e) ?? "form"]: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  const invalid = (name: string) => (errors[name] ? true : undefined);

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <FormField
        id="email"
        label={t("login")}
        labelAddon={
          <Badge variant={profile.emailVerified ? "success" : "outline"} className="ml-2">
            {profile.emailVerified ? tev("verified") : tev("unverified")}
          </Badge>
        }
      >
        <Input id="email" type="email" readOnly disabled value={profile.email} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="firstName" label={tf("firstName")} error={errors.firstName}>
          <Input
            id="firstName"
            name="firstName"
            autoComplete="given-name"
            autoCapitalize="words"
            defaultValue={profile.firstName ?? ""}
            disabled={locked}
            aria-invalid={invalid("firstName")}
          />
        </FormField>
        <FormField id="lastName" label={tf("lastName")} error={errors.lastName}>
          <Input
            id="lastName"
            name="lastName"
            autoComplete="family-name"
            autoCapitalize="words"
            defaultValue={profile.lastName ?? ""}
            disabled={locked}
            aria-invalid={invalid("lastName")}
          />
        </FormField>
      </div>
      <FormField
        id="phone"
        label={tf("phone")}
        hint={t("phoneHint")}
        error={errors.phone}
      >
        <PhoneInput
          id="phone"
          name="phone"
          defaultValue={profile.phone}
          disabled={locked}
          aria-invalid={invalid("phone")}
        />
      </FormField>
        <FormField id="partnerNumber" label={tf("partnerNumber")} hint={t("lockedHint")}>
          <Input
            id="partnerNumber"
            readOnly
            disabled
            value={
              profile.partnerNumber
                ? `${profile.partnerCountry ?? ""} ${profile.partnerNumber}`.trim()
                : ""
            }
          />
        </FormField>
      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      {locked ? (
        <p className="text-sm text-muted-foreground">{t("lockedNotice")}</p>
      ) : (
        <Button type="submit" loading={busy}>
          {t("save")}
        </Button>
      )}
    </form>
  );
}
