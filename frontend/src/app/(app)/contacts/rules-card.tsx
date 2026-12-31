"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { gql } from "@/lib/graphql/client";
import { ACCEPT_PARTNER_RULES_MUTATION } from "@/lib/graphql/operations";
import type { ConsentText } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

export function RulesCard({ rules }: { rules: ConsentText }) {
  const t = useTranslations("contacts");
  const locale = useLocale();
  const errorText = useApiErrorText();
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const text = rules.content.find((c) => c.locale === locale) ?? rules.content[0];

  async function accept() {
    setBusy(true);
    try {
      await gql(ACCEPT_PARTNER_RULES_MUTATION, { textId: rules.id });
      router.refresh();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("rulesTitle")}</CardTitle>
        <CardDescription>{t("rulesHint")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm whitespace-pre-line">{text?.text}</p>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={checked} onCheckedChange={(value) => setChecked(value === true)} />
          {t("rulesAccept")}
        </label>
        <div>
          <Button disabled={!checked || busy} onClick={accept}>
            {t("rulesConfirm")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
