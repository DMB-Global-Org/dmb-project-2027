"use client";

import { InfoIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/password-rules";

/** An (i) next to the password label: a tap opens the rules as a list. */
export function PasswordRulesHint() {
  const t = useTranslations("passwordRules");
  return (
    <Popover>
      <PopoverTrigger
        aria-label={t("open")}
        className="-my-2 -ml-2 inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 md:size-7"
      >
        <InfoIcon className="size-3 -translate-y-1.5" />
      </PopoverTrigger>
      <PopoverContent>
        <p className="mb-2 font-medium">{t("title")}</p>
        <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
          <li>{t("min", { min: MIN_PASSWORD_LENGTH })}</li>
          <li>{t("max", { max: MAX_PASSWORD_LENGTH })}</li>
          <li>{t("chars")}</li>
          <li>{t("tip")}</li>
          <li>{t("same")}</li>
        </ul>
      </PopoverContent>
    </Popover>
  );
}
