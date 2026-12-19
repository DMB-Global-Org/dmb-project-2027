"use client";

import { ExternalLinkIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** The sponsor: name, country and Partner number, and a link to their account in a new tab. */
export function RecommenderValue({
  id,
  name,
  partnerNumber,
}: {
  id: string;
  name: string;
  /** Country and number, already formatted; empty when the sponsor has none. */
  partnerNumber: string;
}) {
  const t = useTranslations("account");
  return (
    <span className="flex flex-wrap items-center gap-1">
      <span>{partnerNumber ? `${name}, ${partnerNumber}` : name}</span>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              nativeButton={false}
              render={<a href={`/accounts/${id}`} target="_blank" rel="noopener noreferrer" />}
              aria-label={t("openAccount")}
            />
          }
        >
          <ExternalLinkIcon />
        </TooltipTrigger>
        <TooltipContent>{t("openAccount")}</TooltipContent>
      </Tooltip>
    </span>
  );
}
