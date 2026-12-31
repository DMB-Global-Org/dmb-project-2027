"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { LOCALES } from "@/i18n/config";
import { gql } from "@/lib/graphql/client";
import { PUBLISH_CONSENT_TEXT_MUTATION } from "@/lib/graphql/operations";
import type { ConsentText } from "@/lib/graphql/types";
import { errorField, useApiErrorText } from "@/lib/use-api-error";

const KINDS = [
  "REGULATIONS",
  "DATA_NOTICE",
  "MARKETING_EMAIL",
  "MARKETING_PARTNER",
  "PARTNER_RULES",
] as const;

export function ConsentTexts({ texts }: { texts: ConsentText[] }) {
  const t = useTranslations("contactSettings");
  const format = useFormatter();
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("textsTitle")}</CardTitle>
        <CardDescription>{t("textsHint")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col divide-y">
        {KINDS.map((kind) => {
          const current = texts.find((text) => text.kind === kind);
          return (
            <div key={kind} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{t(`kinds.${kind}`)}</p>
                  <p className="text-xs text-muted-foreground">
                    {current
                      ? t("version", {
                          version: current.version,
                          date: format.dateTime(new Date(current.createdAt), {
                            dateStyle: "medium",
                          }),
                        })
                      : t("unpublished")}
                  </p>
                </div>
                {editing !== kind && (
                  <Button variant="outline" onClick={() => setEditing(kind)}>
                    {t("edit")}
                  </Button>
                )}
              </div>
              {editing === kind && (
                <TextForm kind={kind} current={current} onClose={() => setEditing(null)} />
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function TextForm({
  kind,
  current,
  onClose,
}: {
  kind: string;
  current: ConsentText | undefined;
  onClose: () => void;
}) {
  const t = useTranslations("contactSettings");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const content = LOCALES.map((locale) => ({ locale, text: String(form.get(locale) ?? "") }));
    setBusy(true);
    setErrors({});
    try {
      const { publishConsentText } = await gql<{ publishConsentText: { version: number } }>(
        PUBLISH_CONSENT_TEXT_MUTATION,
        { kind, content },
      );
      toast.success(t("published", { version: publishConsentText.version }));
      router.refresh();
      onClose();
    } catch (e) {
      setErrors({ [errorField(e) ?? "form"]: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={publish} className="flex flex-col gap-3" noValidate>
      {LOCALES.map((locale) => (
        <FormField
          key={locale}
          id={`${kind}-${locale}`}
          label={t(`locales.${locale}`)}
          error={errors[locale]}
        >
          <Textarea
            id={`${kind}-${locale}`}
            name={locale}
            rows={6}
            defaultValue={current?.content.find((c) => c.locale === locale)?.text ?? ""}
            aria-invalid={errors[locale] ? true : undefined}
          />
        </FormField>
      ))}
      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {t("publish")}
        </Button>
        <Button type="button" variant="outline" onClick={onClose}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
