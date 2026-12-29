"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ChangeEmailButton } from "@/components/change-email-button";
import { ResetSecondFactorButton } from "@/components/reset-second-factor-button";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { gql } from "@/lib/graphql/client";
import { SEND_SETUP_LINKS_MUTATION } from "@/lib/graphql/operations";
import type { Account } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

/** The "Account state" card: the password setup link, the e-mail address and the reset of 2FA (decisions 96, 108, 124). */
export function AccountStatusCard({ account }: { account: Account }) {
  const t = useTranslations("account");
  const format = useFormatter();
  const errorText = useApiErrorText();
  const router = useRouter();
  const allowed = new Set(account.allowedActions);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const canSend = allowed.has("SEND_ACCOUNT_SETUP");
  // Until the password is set the card says what is missing, also for a blocked
  // account: it gets no link, but its address can still be corrected.
  const waiting = account.awaitingSetup;
  const canReset = allowed.has("RESET_SECOND_FACTOR");
  const hasButtons = canSend || canReset || allowed.has("CHANGE_ACCOUNT_EMAIL");
  if (!hasButtons && !waiting) return null;

  async function send() {
    setBusy(true);
    setError(undefined);
    try {
      await gql(SEND_SETUP_LINKS_MUTATION, { ids: [account.id] });
      toast.success(t("saved"));
      router.refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("accountStateSection")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {(canSend || waiting) && (
          <Callout>
            {account.setupLinkSentAt
              ? t("setupLinkSent", {
                  until: format.dateTime(new Date(account.setupLinkExpiresAt ?? 0), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }),
                })
              : t("setupLinkNone")}{" "}
            {t("activateNeedsSetup")}
          </Callout>
        )}
        {hasButtons && (
        <div className="flex flex-wrap items-center gap-2">
          {canSend && (
            <Button variant="outline" disabled={busy} onClick={send}>
              {t("sendSetupLink")}
            </Button>
          )}
          {allowed.has("CHANGE_ACCOUNT_EMAIL") && <ChangeEmailButton account={account} />}
          {canReset && <ResetSecondFactorButton account={account} />}
        </div>
        )}
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
