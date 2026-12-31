"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { gql } from "@/lib/graphql/client";
import {
  ADD_CONTACT_EVENT_MUTATION,
  DELETE_CONTACT_EVENT_MUTATION,
  UPDATE_CONTACT_EVENT_MUTATION,
} from "@/lib/graphql/operations";
import type { ContactEvent, ContactEventKind } from "@/lib/graphql/types";
import { errorField, useApiErrorText } from "@/lib/use-api-error";

const KINDS: ContactEventKind[] = ["BOM", "POM", "QMRA"];

/** Today on this device, as a date field takes it. */
const today = () => new Date().toLocaleDateString("en-CA");

/** Meetings and tests that took place (decision 160). */
export function EventsCard({
  contactId,
  events,
  canAdd,
}: {
  contactId: string;
  events: ContactEvent[];
  canAdd: boolean;
}) {
  const t = useTranslations("events");
  const format = useFormatter();
  // "new" for an entry being added.
  const [edited, setEdited] = useState<ContactEvent | "new" | null>(null);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>{t("title")}</CardTitle>
        {canAdd && (
          <Button variant="outline" onClick={() => setEdited("new")}>
            {t("add")}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col divide-y text-sm">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{event.kind}</span>
                  <span className="text-muted-foreground">
                    {format.dateTime(new Date(event.happenedOn), {
                      dateStyle: "medium",
                      timeZone: "UTC",
                    })}
                    {event.partnerName && ` · ${event.partnerName}`}
                  </span>
                  {event.kind === "QMRA" && (
                    <Badge variant={event.testConsent ? "success" : "destructive"}>
                      {t(event.testConsent ? "testConsent" : "testConsentMissing")}
                    </Badge>
                  )}
                </span>
                {event.canChange && (
                  <Button variant="ghost" size="sm" onClick={() => setEdited(event)}>
                    {t("edit")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      <Dialog open={edited !== null} onOpenChange={(open) => !open && setEdited(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(edited === "new" ? "add" : "edit")}</DialogTitle>
            <DialogDescription>{t("hint")}</DialogDescription>
          </DialogHeader>
          {edited !== null && (
            <EventForm
              contactId={contactId}
              event={edited === "new" ? null : edited}
              onDone={() => setEdited(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function EventForm({
  contactId,
  event,
  onDone,
}: {
  contactId: string;
  event: ContactEvent | null;
  onDone: () => void;
}) {
  const t = useTranslations("events");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [kind, setKind] = useState<ContactEventKind>(event?.kind ?? "BOM");
  const [testConsent, setTestConsent] = useState(event?.testConsent ?? false);
  const [deleting, setDeleting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function send(mutation: string, variables: Record<string, unknown>, done: string) {
    setBusy(true);
    setErrors({});
    try {
      await gql(mutation, variables);
      toast.success(done);
      onDone();
      router.refresh();
    } catch (e) {
      setErrors({ [errorField(e) ?? "form"]: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  function save(submitted: FormEvent<HTMLFormElement>) {
    submitted.preventDefault();
    const happenedOn = String(new FormData(submitted.currentTarget).get("happenedOn") ?? "");
    const input = { kind, happenedOn, testConsent: kind === "QMRA" && testConsent };
    void (event
      ? send(UPDATE_CONTACT_EVENT_MUTATION, { id: event.id, input }, t("saved"))
      : send(ADD_CONTACT_EVENT_MUTATION, { contactId, input }, t("saved")));
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4" noValidate>
      <FormField id="kind" label={t("kind")}>
        <NativeSelect
          id="kind"
          value={kind}
          onChange={(e) => setKind(e.target.value as ContactEventKind)}
        >
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id="happenedOn" label={t("date")} error={errors.happenedOn}>
        <Input
          id="happenedOn"
          name="happenedOn"
          type="date"
          min="2000-01-01"
          max={today()}
          defaultValue={event?.happenedOn ?? today()}
          aria-invalid={errors.happenedOn ? true : undefined}
        />
      </FormField>
      {kind === "QMRA" && (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={testConsent} onCheckedChange={(on) => setTestConsent(on === true)} />
          {t("testConsent")}
        </label>
      )}
      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {t("save")}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          {t("cancel")}
        </Button>
        {event && (
          <Button
            type="button"
            variant="destructive"
            className="ml-auto"
            disabled={busy}
            // The second press deletes.
            onClick={() =>
              deleting
                ? void send(DELETE_CONTACT_EVENT_MUTATION, { id: event.id }, t("deleted"))
                : setDeleting(true)
            }
          >
            {t(deleting ? "deleteConfirm" : "delete")}
          </Button>
        )}
      </div>
    </form>
  );
}
