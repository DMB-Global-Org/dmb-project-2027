"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { gql } from "@/lib/graphql/client";
import { DELETE_CONTACT_MUTATION, UPDATE_CONTACT_MUTATION } from "@/lib/graphql/operations";
import type { ContactCard, Interest } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";
import { ContactForm } from "../../contact-form";
import { AmwayRegistration } from "./amway-registration";
import { EventsCard } from "./events-card";
import { HandOverCard } from "./hand-over-card";

/** What a person agrees to on the registration form. */
const CONSENT_KINDS = [
  "REGULATIONS",
  "DATA_NOTICE",
  "MARKETING_EMAIL",
  "MARKETING_PARTNER",
] as const;

export function ContactDetails({
  card,
  interests,
  countries,
}: {
  card: ContactCard;
  interests: Interest[];
  countries: string[];
}) {
  const t = useTranslations("contacts");
  const tk = useTranslations("contactSettings.kinds");
  const format = useFormatter();
  const errorText = useApiErrorText();
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const { contact, infoMessage, canDelete } = card;

  // A Partner accepts the regulations with their account, which the card does
  // not hold: nothing is called missing there.
  const consentRows = CONSENT_KINDS.map((kind) => {
    const records = card.consents.filter((c) => c.kind === kind);
    const given = records
      .filter((c) => !c.withdrawn)
      .toSorted((a, b) => b.givenAt.localeCompare(a.givenAt))[0];
    const state = given ? "given" : records.length > 0 ? "withdrawn" : "missing";
    return { kind, state, givenAt: given?.givenAt } as const;
  }).filter((row) => contact.stage !== "PARTNER" || row.state !== "missing");

  async function copy(message: string) {
    try {
      await navigator.clipboard.writeText(message);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await gql(DELETE_CONTACT_MUTATION, { id: contact.id });
      toast.success(t("deleted"));
      router.push("/contacts");
      router.refresh();
    } catch (e) {
      toast.error(errorText(e));
      setDeleting(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {infoMessage && !contact.confirmed && !contact.email && (
        <Card>
          <CardHeader>
            <CardTitle>{t("messageTitle")}</CardTitle>
            <CardDescription>{t("messageHint")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="rounded-lg border p-3 text-sm whitespace-pre-line">{infoMessage}</p>
            <div>
              <Button onClick={() => copy(infoMessage)}>{t("copy")}</Button>
            </div>
          </CardContent>
        </Card>
      )}
      {contact.deletionInDays !== null && (
        <p className="rounded-lg border p-3 text-sm">
          {t(contact.email ? "deletionWarning" : "deletionWarningNoEmail", {
            days: contact.deletionInDays,
          })}
        </p>
      )}
      {consentRows.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t("consentsTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2 text-sm">
              {consentRows.map((row) => (
                <li key={row.kind} className="flex flex-wrap items-center justify-between gap-2">
                  <span className={row.state === "given" ? undefined : "text-destructive"}>
                    {tk(row.kind)}
                  </span>
                  <span className="flex items-center gap-2">
                    {row.givenAt && (
                      <span className="text-muted-foreground">
                        {format.dateTime(new Date(row.givenAt), { dateStyle: "medium" })}
                      </span>
                    )}
                    <Badge variant={row.state === "given" ? "success" : "destructive"}>
                      {t(`consentStates.${row.state}`)}
                    </Badge>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      <EventsCard contactId={contact.id} events={card.events} canAdd={card.canAddEvent} />
      <Card>
        <CardContent>
          <ContactForm
            contact={contact}
            interests={interests}
            countries={countries}
            onSave={async (input) => {
              await gql(UPDATE_CONTACT_MUTATION, { id: contact.id, input });
              toast.success(t("saved"));
              router.refresh();
            }}
          />
        </CardContent>
      </Card>
      {card.canHandOver && <HandOverCard contactId={contact.id} />}
      {card.canInvite && <AmwayRegistration id={contact.id} countries={card.partnerCountries} />}
      {canDelete && (
        <div className="flex justify-end">
          <Button variant="destructive" onClick={() => setDeleting(true)}>
            {t("deleteContact")}
          </Button>
        </div>
      )}
      <Dialog open={deleting} onOpenChange={setDeleting}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deleteTitle")}</DialogTitle>
            <DialogDescription>{t("deleteText")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(false)}>
              {t("cancel")}
            </Button>
            <Button variant="destructive" disabled={busy} onClick={remove}>
              {t("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
