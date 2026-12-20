"use client";

import { ExternalLinkIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { UplinePerson } from "@/lib/graphql/types";
import { ContactValue } from "./contact-value";

/**
 * A person above the account (sponsor or direct Platinum): name, country and Partner number with a link to their account
 * in a new tab (when the caller may open it), then e-mail and phone, each on
 * its own line, when known (decision 120).
 */
export function UplinePersonValue({ person }: { person: UplinePerson }) {
  const t = useTranslations("account");
  const name = [person.firstName, person.lastName]
    .filter(Boolean)
    .join(" ");
  const number = [person.partnerCountry, person.partnerNumber]
    .filter(Boolean)
    .join(" ");
  return (
    <span className="flex flex-col items-start gap-1">
      <span className="flex flex-wrap items-center gap-1">
        <span>{[name, number].filter(Boolean).join(", ") || "–"}</span>
        {person.canOpen && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  nativeButton={false}
                  className="text-muted-foreground"
                  render={
                    <a
                      href={`/accounts/${person.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    />
                  }
                  aria-label={t("openAccount")}
                />
              }
            >
              <ExternalLinkIcon />
            </TooltipTrigger>
            <TooltipContent>{t("openAccount")}</TooltipContent>
          </Tooltip>
        )}
      </span>
      {person.email && (
        <ContactValue kind="email" value={person.email} />
      )}
      {person.phone && (
        <ContactValue kind="phone" value={person.phone} />
      )}
    </span>
  );
}
