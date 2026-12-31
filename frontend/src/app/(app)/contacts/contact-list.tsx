"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import { CREATE_CONTACT_MUTATION } from "@/lib/graphql/operations";
import type { ContactsOverview } from "@/lib/graphql/types";
import { searchMatcher } from "@/lib/search";
import { ContactForm } from "./contact-form";

export function ContactList({
  overview,
  mayAdd,
  startAdding = false,
}: {
  overview: ContactsOverview;
  mayAdd: boolean;
  /** Opens the quick entry straight away ("Add a person" screen). */
  startAdding?: boolean;
}) {
  const t = useTranslations("contacts");
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(startAdding && mayAdd);
  const { contacts, interests, countries } = overview;

  const expiring = contacts.filter((c) => c.deletionInDays !== null).length;
  const matches = searchMatcher(query);
  const shown = matches
    ? contacts.filter((c) =>
        matches([c.firstName, c.lastName, c.email, c.phone, c.caretakerName]),
      )
    : contacts;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Input
          type="search"
          className="min-w-40 flex-1"
          aria-label={t("search")}
          placeholder={t("search")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {mayAdd && <Button onClick={() => setAdding(true)}>{t("add")}</Button>}
      </div>

      {expiring > 0 && (
        <p className="rounded-lg border p-3 text-sm">{t("expiring", { count: expiring })}</p>
      )}

      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t(contacts.length === 0 ? "empty" : "noMatches")}
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {shown.map((c) => (
            <li key={c.id}>
              <Link href={`/contacts/${c.id}`} className="flex flex-col gap-1 p-3 hover:bg-muted/50">
                <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {[c.firstName, c.lastName].filter(Boolean).join(" ")}
                  <Badge variant="outline">{t(`stages.${c.stage}`)}</Badge>
                  {c.inherited && <Badge>{t("inherited")}</Badge>}
                  {c.deletionInDays !== null && (
                    <Badge variant="destructive">
                      {t("deletionSoon", { days: c.deletionInDays })}
                    </Badge>
                  )}
                </span>
                <span className="text-xs text-muted-foreground">
                  {[c.email, c.phone].filter(Boolean).join(" · ")}
                </span>
                {c.caretakerName && (
                  <span className="text-xs text-muted-foreground">
                    {t("caretaker", { name: c.caretakerName })}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("add")}</DialogTitle>
            <DialogDescription>{t("addHint")}</DialogDescription>
          </DialogHeader>
          <ContactForm
            interests={interests}
            countries={countries}
            onCancel={() => setAdding(false)}
            onSave={async (input) => {
              const { createContact } = await gql<{ createContact: { id: string } }>(
                CREATE_CONTACT_MUTATION,
                { input },
              );
              toast.success(t("added"));
              // On to the card, where the message to copy waits.
              router.push(`/contacts/${createContact.id}`);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
