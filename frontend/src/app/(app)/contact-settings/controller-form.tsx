"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import { SAVE_DATA_CONTROLLER_MUTATION } from "@/lib/graphql/operations";
import { errorField, useApiErrorText } from "@/lib/use-api-error";

const FIELDS = [
  "name",
  "street",
  "postalCode",
  "city",
  "country",
  "registryNumber",
  "email",
  "phone",
] as const;

export function ControllerForm({ controller }: { controller: Record<string, string> | null }) {
  const t = useTranslations("contactSettings");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = Object.fromEntries(FIELDS.map((f) => [f, String(form.get(f) ?? "")]));
    setBusy(true);
    setErrors({});
    try {
      await gql(SAVE_DATA_CONTROLLER_MUTATION, { input });
      toast.success(t("saved"));
      router.refresh();
    } catch (e) {
      setErrors({ [errorField(e) ?? "form"]: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("controllerTitle")}</CardTitle>
        <CardDescription>{t("controllerHint")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2" noValidate>
          {FIELDS.map((field) => (
            <FormField
              key={field}
              id={`controller-${field}`}
              label={t(`fields.${field}`)}
              error={errors[field]}
            >
              <Input
                id={`controller-${field}`}
                name={field}
                type={field === "email" ? "email" : "text"}
                defaultValue={controller?.[field] ?? ""}
                aria-invalid={errors[field] ? true : undefined}
              />
            </FormField>
          ))}
          <div className="sm:col-span-2">
            {errors.form && (
              <p role="alert" className="mb-2 text-sm text-destructive">
                {errors.form}
              </p>
            )}
            <Button type="submit" disabled={busy}>
              {t("save")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
