"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { gql } from "@/lib/graphql/client";
import { START_GUEST_MODE_MUTATION } from "@/lib/graphql/operations";
import { GUEST_LOCALE_KEY } from "@/lib/guest-locale";
import { useApiErrorText } from "@/lib/use-api-error";

export function GuestButton() {
  const t = useTranslations("contacts");
  const locale = useLocale();
  const errorText = useApiErrorText();
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    try {
      await gql(START_GUEST_MODE_MUTATION);
      sessionStorage.setItem(GUEST_LOCALE_KEY, locale);
      // A full load, so that no page of the Partner's stays in memory.
      window.location.replace("/guest");
    } catch (e) {
      toast.error(errorText(e));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <Button size="lg" disabled={busy} onClick={start}>
        {t("fillOnMyPhone")}
      </Button>
      <p className="text-xs text-muted-foreground">{t("fillOnMyPhoneHint")}</p>
    </div>
  );
}
