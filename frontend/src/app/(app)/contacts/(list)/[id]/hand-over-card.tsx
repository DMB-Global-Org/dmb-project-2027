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
import { HAND_OVER_CONTACT_MUTATION, HANDOVER_RECIPIENT_QUERY } from "@/lib/graphql/operations";
import { useApiErrorText } from "@/lib/use-api-error";

/** Passing the person to another Partner, who is named before it happens. */
export function HandOverCard({ contactId }: { contactId: string }) {
  const t = useTranslations("handover");
  const tf = useTranslations("fields");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (name === null) {
        const { handoverRecipient } = await gql<{ handoverRecipient: { name: string } }>(
          HANDOVER_RECIPIENT_QUERY,
          { contactId, email },
        );
        setName(handoverRecipient.name);
      } else {
        await gql(HAND_OVER_CONTACT_MUTATION, { contactId, email });
        toast.success(t("done", { name }));
        router.push("/contacts");
        router.refresh();
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("hint")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
          <FormField id="handoverEmail" label={tf("email")}>
            <Input
              id="handoverEmail"
              type="email"
              value={email}
              // Another address is another person: check again.
              onChange={(e) => {
                setEmail(e.target.value);
                setName(null);
              }}
            />
          </FormField>
          {name !== null && (
            <p role="status" className="text-sm">
              {t("confirmText", { name })}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="self-start" disabled={busy || email.trim() === ""}>
            {t(name === null ? "check" : "confirm")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
