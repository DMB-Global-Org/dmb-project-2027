"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { CountrySelect } from "@/components/country-select";
import { FormField } from "@/components/form-field";
import { PhoneInput } from "@/components/phone-input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import {
  UPDATE_ACCOUNT_DATA_MUTATION,
  UPDATE_PARTNER_NUMBER_MUTATION,
} from "@/lib/graphql/operations";
import type { Account } from "@/lib/graphql/types";
import { errorField, useApiErrorText } from "@/lib/use-api-error";
import { Section } from "./section";

/** Actions that put the card on the page. */
export const DATA_CARD_ACTIONS = ["UPDATE_ACCOUNT", "CHANGE_PARTNER_NUMBER"] as const;

function Alert({ text }: { text?: string }) {
  return text ? (
    <p role="alert" className="text-xs text-destructive">
      {text}
    </p>
  ) : null;
}

/** The person's name and phone, and the Partner number with its country. */
export function AccountDataCard({
  account,
  className,
}: {
  account: Account;
  className?: string;
}) {
  const t = useTranslations("account");
  const tf = useTranslations("fields");
  const errorText = useApiErrorText();
  const router = useRouter();
  const allowed = new Set(account.allowedActions);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const id = account.id;

  if (!DATA_CARD_ACTIONS.some((a) => allowed.has(a))) return null;

  /** Runs one change; reports the result and reloads the page data. */
  async function run(key: string, action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setErrors({});
    try {
      await action();
      toast.success(t("saved"));
      router.refresh();
      return true;
    } catch (e) {
      setErrors({ [errorField(e) ?? key]: errorText(e) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

  function saveData(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    return run("data", () =>
      gql(UPDATE_ACCOUNT_DATA_MUTATION, {
        id,
        input: {
          firstName: text(form, "firstName") || undefined,
          lastName: text(form, "lastName") || undefined,
          phone: text(form, "phone") || undefined,
        },
      }),
    );
  }

  function saveNumber(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    return run("number", () =>
      gql(UPDATE_PARTNER_NUMBER_MUTATION, {
        id,
        input: {
          country: text(form, "country") || undefined,
          partnerNumber: text(form, "partnerNumber"),
        },
      }),
    );
  }

  return (
    <Card className={className}>
      <CardContent className="flex flex-col gap-4">
        {allowed.has("UPDATE_ACCOUNT") && (
          <Section title={t("dataSection")}>
            <form onSubmit={saveData} className="grid grid-cols-2 gap-3" noValidate>
              <FormField id="firstName" label={tf("firstName")} error={errors.firstName}>
                <Input id="firstName" name="firstName" defaultValue={account.firstName ?? ""} />
              </FormField>
              <FormField id="lastName" label={tf("lastName")} error={errors.lastName}>
                <Input id="lastName" name="lastName" defaultValue={account.lastName ?? ""} />
              </FormField>
              <div className="col-span-2">
                <FormField id="phone" label={tf("phone")} error={errors.phone}>
                  <PhoneInput id="phone" name="phone" defaultValue={account.phone} />
                </FormField>
              </div>
              <div className="col-span-2 flex flex-col gap-2">
                <div>
                  <Button type="submit" disabled={busy}>
                    {t("save")}
                  </Button>
                </div>
                <Alert text={errors.data} />
              </div>
            </form>
          </Section>
        )}

        {allowed.has("CHANGE_PARTNER_NUMBER") && (
          <Section title={t("numberSection")}>
            <form
              onSubmit={saveNumber}
              className="grid grid-cols-[9rem_1fr] gap-3"
              noValidate
            >
              <FormField id="country" label={tf("country")} error={errors.country}>
                <CountrySelect
                  id="country"
                  name="country"
                  countries={account.partnerCountries}
                  value={account.partnerCountry}
                  aria-invalid={errors.country ? true : undefined}
                />
              </FormField>
              <FormField
                id="partnerNumber"
                label={tf("partnerNumber")}
                error={errors.partnerNumber}
              >
                <Input
                  id="partnerNumber"
                  name="partnerNumber"
                  inputMode="numeric"
                  defaultValue={account.partnerNumber ?? ""}
                />
              </FormField>
              <div className="col-span-2 flex flex-col gap-2">
                <div>
                  <Button type="submit" disabled={busy}>
                    {t("save")}
                  </Button>
                </div>
                <Alert text={errors.number} />
              </div>
            </form>
          </Section>
        )}
      </CardContent>
    </Card>
  );
}
