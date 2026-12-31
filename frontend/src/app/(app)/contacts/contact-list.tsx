"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter, useSearchParams, useSelectedLayoutSegment } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
}: {
  overview: ContactsOverview;
  mayAdd: boolean;
}) {
  const t = useTranslations("contacts");
  const router = useRouter();
  const [query, setQuery] = useState("");
  // "?add" opens the quick entry straight away ("Add a person" screen).
  const startAdding = useSearchParams().has("add");
  const [adding, setAdding] = useState(startAdding && mayAdd);
  const selectedId = useSelectedLayoutSegment();
  const { contacts, interests, countries } = overview;

  const expiring = contacts.filter((c) => c.deletionInDays !== null).length;
  const matches = searchMatcher(query);
  const shown = matches
    ? contacts.filter((c) =>
        matches([c.firstName, c.lastName, c.email, c.phone, c.caretakerName]),
      )
    : contacts;

  // Opening an inherited card takes the mark off; the list has to catch up.
  const inheritedOpened = contacts.some((c) => c.id === selectedId && c.inherited);
  useEffect(() => {
    if (inheritedOpened) router.refresh();
  }, [inheritedOpened, router]);

  return (
    <div className="flex flex-col gap-3 lg:min-h-0 lg:flex-1">
      <Input
        type="search"
        aria-label={t("search")}
        placeholder={t("search")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {expiring > 0 && (
        <p className="rounded-lg border p-3 text-sm">{t("expiring", { count: expiring })}</p>
      )}

      {/* Only the people scroll; the search stays. */}
      <div className="lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain">
        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t(contacts.length === 0 ? "empty" : "noMatches")}
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {shown.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/contacts/${c.id}`}
                  aria-current={c.id === selectedId ? "page" : undefined}
                  className="flex flex-col gap-1 p-3 hover:bg-muted/50 aria-[current=page]:bg-muted"
                >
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
      </div>

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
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
              setAdding(false);
              // On to the card, where the message to copy waits.
              router.push(`/contacts/${createContact.id}`);
              router.refresh();
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
