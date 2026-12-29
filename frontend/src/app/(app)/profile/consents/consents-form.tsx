"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { gql } from "@/lib/graphql/client";
import { UPDATE_PROFILE_MUTATION } from "@/lib/graphql/operations";
import { useApiErrorText } from "@/lib/use-api-error";

/** The one acceptance of terms and consents; once given it stays. */
export function ConsentsForm({ acceptedAt }: { acceptedAt: string | null }) {
  const t = useTranslations("profile");
  const format = useFormatter();
  const errorText = useApiErrorText();
  const router = useRouter();
  const [consent, setConsent] = useState(Boolean(acceptedAt));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await gql(UPDATE_PROFILE_MUTATION, { input: { acceptConsents: true } });
      toast.success(t("saved"));
      router.refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div className="flex items-start gap-2">
        <Checkbox
          id="consents"
          checked={consent}
          disabled={Boolean(acceptedAt)}
          onCheckedChange={(checked) => setConsent(checked === true)}
        />
        <Label htmlFor="consents" className="cursor-pointer font-normal leading-snug">
          {t("consents")}
        </Label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {acceptedAt ? (
        <p className="text-sm text-muted-foreground">
          {t("acceptedAt", { date: format.dateTime(new Date(acceptedAt), { dateStyle: "medium" }) })}
        </p>
      ) : (
        <Button type="submit" loading={busy} disabled={!consent}>
          {t("save")}
        </Button>
      )}
    </form>
  );
}
