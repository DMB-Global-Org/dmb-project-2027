"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { gql } from "@/lib/graphql/client";
import { REASSIGN_CONTACTS_MUTATION } from "@/lib/graphql/operations";
import type { ReassignableContacts } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

/** A blocked Partner's people, by name, for the Platinum to pass on. */
export function AccountContactsCard({
  accountId,
  data,
}: {
  accountId: string;
  data: ReassignableContacts;
}) {
  const t = useTranslations("handover");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [chosen, setChosen] = useState<string[]>([]);
  const [recipient, setRecipient] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await gql(REASSIGN_CONTACTS_MUTATION, {
        accountId,
        contactIds: chosen,
        recipientId: recipient,
      });
      toast.success(t("reassigned", { count: chosen.length }));
      setChosen([]);
      router.refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("reassignTitle")}</CardTitle>
        <CardDescription>{t("reassignHint")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className="flex max-h-72 flex-col gap-2 overflow-y-auto">
            {data.contacts.map((contact) => (
              <label key={contact.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={chosen.includes(contact.id)}
                  onCheckedChange={(on) =>
                    setChosen((ids) =>
                      on === true ? [...ids, contact.id] : ids.filter((id) => id !== contact.id),
                    )
                  }
                />
                {contact.name}
              </label>
            ))}
          </div>
          <FormField id="recipient" label={t("recipient")}>
            <NativeSelect
              id="recipient"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
            >
              <option value="">{t("choose")}</option>
              {data.recipients.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button
            type="submit"
            className="self-start"
            disabled={busy || chosen.length === 0 || recipient === ""}
          >
            {t("reassign")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
