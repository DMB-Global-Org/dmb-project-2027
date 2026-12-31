"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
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
import { ContactForm } from "../contact-form";
import { AmwayRegistration } from "./amway-registration";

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
      {contact.email && (
        <p className="text-sm text-muted-foreground">
          {t(contact.confirmed ? "emailConfirmed" : "emailUnconfirmed")}
        </p>
      )}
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
      {card.consents.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t("consentsTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-1 text-sm">
              {card.consents.map((c) => (
                <li key={`${c.kind}-${c.version}`}>
                  {tk(c.kind)}
                  <span className="text-muted-foreground">
                    {" · "}
                    {format.dateTime(new Date(c.givenAt), { dateStyle: "medium" })}
                    {c.withdrawn && ` · ${t("withdrawn")}`}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      {card.canInvite && <AmwayRegistration id={contact.id} countries={card.partnerCountries} />}
      {canDelete && (
        <div>
          <Button variant="outline" onClick={() => setDeleting(true)}>
            {t("delete")}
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
