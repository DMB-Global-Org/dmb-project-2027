"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { gql } from "@/lib/graphql/client";
import { SAVE_CARETAKER_EMAILS_MUTATION } from "@/lib/graphql/operations";
import type { ContactSettings } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

const WHO = ["previous", "next", "person"] as const;

/** Who gets an e-mail when a person's care Partner changes (decision 149). */
export function CaretakerEmails({ value }: { value: ContactSettings["caretakerEmails"] }) {
  const t = useTranslations("handover");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [wanted, setWanted] = useState(value);
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await gql(SAVE_CARETAKER_EMAILS_MUTATION, wanted);
      toast.success(t("emailsSaved"));
      router.refresh();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("emailsTitle")}</CardTitle>
        <CardDescription>{t("emailsHint")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="flex flex-col gap-3">
          {WHO.map((who) => (
            <label key={who} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={wanted[who]}
                onCheckedChange={(on) => setWanted((w) => ({ ...w, [who]: on === true }))}
              />
              {t(`who.${who}`)}
            </label>
          ))}
          <Button type="submit" className="self-start" disabled={busy}>
            {t("save")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
