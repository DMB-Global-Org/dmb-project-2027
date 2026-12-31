"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import { REQUEST_MY_DATA_LINK_MUTATION } from "@/lib/graphql/operations";
import { useApiErrorText } from "@/lib/use-api-error";

export function RequestForm() {
  const t = useTranslations("my");
  const tf = useTranslations("fields");
  const errorText = useApiErrorText();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    setBusy(true);
    setError("");
    try {
      await gql(REQUEST_MY_DATA_LINK_MUTATION, { email });
      setSent(true);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <p role="status" className="text-sm">
        {t("requested")}
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <FormField id="email" label={tf("email")} error={error || undefined}>
        <Input id="email" name="email" type="email" autoComplete="email" />
      </FormField>
      <Button type="submit" disabled={busy}>
        {t("send")}
      </Button>
    </form>
  );
}
