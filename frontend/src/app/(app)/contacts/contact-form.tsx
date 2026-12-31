"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { CountrySelect } from "@/components/country-select";
import { FormField } from "@/components/form-field";
import { PhoneInput } from "@/components/phone-input";
import { SocialFields } from "@/components/social-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { LOCALES } from "@/i18n/config";
import { ApiError } from "@/lib/graphql/errors";
import type { Contact, Interest } from "@/lib/graphql/types";
import { socialInput } from "@/lib/social";
import { errorField, useApiErrorText } from "@/lib/use-api-error";

/**
 * The quick entry and, with a `contact`, the person card: the card adds what a
 * Partner learns later (stage, Amway customer number).
 */
export function ContactForm({
  contact,
  interests,
  countries,
  onSave,
  onCancel,
}: {
  contact?: Contact;
  interests: Interest[];
  countries: string[];
  onSave: (input: Record<string, unknown>) => Promise<void>;
  onCancel?: () => void;
}) {
  const t = useTranslations("contacts");
  const tf = useTranslations("fields");
  const ts = useTranslations("social");
  const tl = useTranslations("contactSettings.locales");
  const locale = useLocale();
  const errorText = useApiErrorText();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [existingId, setExistingId] = useState<string | null>(null);
  const [phoneKnown, setPhoneKnown] = useState(false);
  const [chosen, setChosen] = useState<string[]>(contact?.interestIds ?? []);
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    const input = {
      firstName: value("firstName"),
      lastName: value("lastName"),
      email: value("email"),
      phone: value("phone"),
      locale: value("locale"),
      ...(contact && {
        stage: contact.stage === "PARTNER" ? "CONTACT" : value("stage"),
        amwayCustomerNumber: value("amwayCustomerNumber"),
        amwayCustomerCountry: value("amwayCustomerCountry"),
      }),
      ...(contact && { socialLinks: socialInput(form) }),
      interestIds: chosen,
      confirmPhone: phoneKnown,
    };
    if (!input.email && !input.phone) {
      setErrors({ form: t("emailOrPhone") });
      return;
    }
    if ("amwayCustomerNumber" in input && input.amwayCustomerNumber && !input.email) {
      setErrors({ email: t("emailForNumber") });
      return;
    }
    setBusy(true);
    setErrors({});
    setExistingId(null);
    try {
      await onSave(input);
    } catch (e) {
      const api = e instanceof ApiError ? e : null;
      if (api?.code === "PHONE_KNOWN") setPhoneKnown(true);
      if (typeof api?.details.id === "string") setExistingId(api.details.id);
      // Messages about who is in dMb are more than a field being wrong.
      const field = api?.code === "VALIDATION_FAILED" ? errorField(e) : null;
      setErrors({ [field ?? "form"]: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  const invalid = (name: string) => (errors[name] ? true : undefined);
  const offered = interests.filter((i) => i.active || chosen.includes(i.id));

  return (
    <form onSubmit={save} className="@container grid gap-4" noValidate>
      <div className="grid gap-4 @md:grid-cols-2">
      {(["firstName", "lastName"] as const).map((name) => (
        <FormField key={name} id={name} label={tf(name)} error={errors[name]}>
          <Input
            id={name}
            name={name}
            defaultValue={contact?.[name] ?? ""}
            maxLength={100}
            autoComplete="off"
            aria-invalid={invalid(name)}
          />
        </FormField>
      ))}
      <FormField id="email" label={tf("email")} error={errors.email}>
        <Input
          id="email"
          name="email"
          type="email"
          defaultValue={contact?.email ?? ""}
          autoComplete="off"
          aria-invalid={invalid("email")}
        />
      </FormField>
      <FormField id="phone" label={tf("phone")} error={errors.phone}>
        <PhoneInput
          id="phone"
          name="phone"
          defaultValue={contact?.phone}
          aria-invalid={invalid("phone")}
        />
      </FormField>
      <FormField id="locale" label={t("language")}>
        <NativeSelect id="locale" name="locale" defaultValue={contact?.locale ?? locale}>
          {LOCALES.map((l) => (
            <option key={l} value={l}>
              {tl(l)}
            </option>
          ))}
        </NativeSelect>
      </FormField>

      {contact && (
        <>
          {contact.stage !== "PARTNER" && (
            <FormField id="stage" label={t("stage")}>
              <NativeSelect id="stage" name="stage" defaultValue={contact.stage}>
                <option value="CONTACT">{t("stages.CONTACT")}</option>
                <option value="CUSTOMER">{t("stages.CUSTOMER")}</option>
              </NativeSelect>
            </FormField>
          )}
          <FormField
            id="amwayCustomerNumber"
            label={t("customerNumber")}
            error={errors.amwayCustomerNumber}
          >
            <Input
              id="amwayCustomerNumber"
              name="amwayCustomerNumber"
              defaultValue={contact.amwayCustomerNumber ?? ""}
              maxLength={30}
              inputMode="numeric"
            />
          </FormField>
          <FormField
            id="amwayCustomerCountry"
            label={t("customerCountry")}
            error={errors.amwayCustomerCountry}
          >
            <CountrySelect
              id="amwayCustomerCountry"
              name="amwayCustomerCountry"
              countries={countries}
              value={contact.amwayCustomerCountry}
            />
          </FormField>
        </>
      )}

      {contact && (
        <fieldset className="@md:col-span-2">
          <legend className="mb-2 text-sm font-medium">{ts("title")}</legend>
          <div className="grid gap-4 @md:grid-cols-2">
            <SocialFields value={contact.socialLinks} errors={errors} />
          </div>
        </fieldset>
      )}

      <fieldset className="flex flex-col gap-2 @md:col-span-2">
        <legend className="mb-2 text-sm font-medium">{t("interests")}</legend>
        <div className="grid gap-3 @md:grid-cols-2">
          {offered.map((item) => (
            <label key={item.id} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={chosen.includes(item.id)}
                onCheckedChange={(on) =>
                  setChosen((ids) =>
                    on === true ? [...ids, item.id] : ids.filter((id) => id !== item.id),
                  )
                }
              />
              {item.name}
              {!item.active && ` (${t("off")})`}
            </label>
          ))}
        </div>
      </fieldset>

      {errors.form && (
        <div role="alert" className="text-sm text-destructive @md:col-span-2">
          <p>{errors.form}</p>
          {existingId && (
            <Link href={`/contacts/${existingId}`} className="underline">
              {t("openExisting")}
            </Link>
          )}
        </div>
      )}
      <div className="flex gap-2 @md:col-span-2">
        <Button type="submit" disabled={busy} className={contact ? "w-full" : undefined}>
          {t(phoneKnown ? "saveAnyway" : "save")}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            {t("cancel")}
          </Button>
        )}
      </div>
      </div>
    </form>
  );
}
