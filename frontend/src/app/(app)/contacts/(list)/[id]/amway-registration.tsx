"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { CountrySelect } from "@/components/country-select";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import { INVITE_CONTACT_MUTATION } from "@/lib/graphql/operations";
import { errorField, useApiErrorText } from "@/lib/use-api-error";

/** The person registered with Amway under this Partner: a link for them. */
export function AmwayRegistration({ id, countries }: { id: string; countries: string[] }) {
  const t = useTranslations("contacts");
  const tf = useTranslations("fields");
  const errorText = useApiErrorText();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setErrors({});
    try {
      const { inviteContact } = await gql<{ inviteContact: string }>(INVITE_CONTACT_MUTATION, {
        id,
        partnerNumber: String(form.get("partnerNumber") ?? ""),
        partnerCountry: String(form.get("country") ?? ""),
      });
      setUrl(inviteContact);
    } catch (e) {
      setErrors({ [errorField(e) ?? "form"]: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("amwayTitle")}</CardTitle>
        <CardDescription>{t("amwayHint")}</CardDescription>
      </CardHeader>
      <CardContent>
        {url ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm">{t("linkHint")}</p>
            <p className="rounded-lg border p-3 text-sm break-all">{url}</p>
            <div>
              <Button onClick={() => copy(url)}>{t("copyLink")}</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={prepare} className="@container" noValidate>
            <div className="grid gap-3 @md:grid-cols-[12rem_1fr]">
            <FormField id="country" label={tf("country")} error={errors.country}>
              <CountrySelect id="country" name="country" countries={countries} />
            </FormField>
            <FormField id="partnerNumber" label={tf("partnerNumber")} error={errors.partnerNumber}>
              <Input
                id="partnerNumber"
                name="partnerNumber"
                inputMode="numeric"
                aria-invalid={errors.partnerNumber ? true : undefined}
              />
            </FormField>
            <div className="@md:col-span-2">
              {errors.form && (
                <p role="alert" className="mb-2 text-sm text-destructive">
                  {errors.form}
                </p>
              )}
              <Button type="submit" disabled={busy}>
                {t("prepareLink")}
              </Button>
            </div>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
