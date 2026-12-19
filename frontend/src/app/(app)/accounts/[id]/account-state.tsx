"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { gql } from "@/lib/graphql/client";
import { ACTIVATE_MUTATION, DEACTIVATE_MUTATION } from "@/lib/graphql/operations";
import { displayName, type Account } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";
import { Section } from "./section";

/** The "Account state" section of the details card: activate / block. */
export function AccountStateSection({ account }: { account: Account }) {
  const t = useTranslations("account");
  const errorText = useApiErrorText();
  const router = useRouter();
  const allowed = new Set(account.allowedActions);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [blockOpen, setBlockOpen] = useState(false);

  if (!allowed.has("ACTIVATE") && !allowed.has("DEACTIVATE")) return null;

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      toast.success(t("saved"));
      router.refresh();
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const alert = error ? (
    <p role="alert" className="text-xs text-destructive">
      {error}
    </p>
  ) : null;

  return (
    <Section title={t("accessSection")}>
      {/* Before the password is set, the account-state section above already says what is missing. */}
      {!allowed.has("ACTIVATE") &&
        account.state !== "ACTIVE" &&
        !account.profileCompleted &&
        !account.awaitingSetup && <Callout>{t("activateNeedsProfile")}</Callout>}
      <div className="flex flex-wrap gap-2">
        {allowed.has("ACTIVATE") && (
          <Button disabled={busy} onClick={() => run(() => gql(ACTIVATE_MUTATION, { id: account.id }))}>
            {t(account.state === "DEACTIVATED" ? "unblock" : "activate")}
          </Button>
        )}
        {allowed.has("DEACTIVATE") && (
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => {
              setError(undefined);
              setBlockOpen(true);
            }}
          >
            {t("block")}
          </Button>
        )}
      </div>
      {alert}

      <Dialog open={blockOpen} onOpenChange={setBlockOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("blockTitle", { name: displayName(account) })}</DialogTitle>
            <DialogDescription>{t("blockText")}</DialogDescription>
          </DialogHeader>
          {alert}
          <DialogFooter>
            <Button variant="outline" onClick={() => setBlockOpen(false)}>
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                const done = await run(() => gql(DEACTIVATE_MUTATION, { id: account.id }));
                if (done) setBlockOpen(false);
              }}
            >
              {t("block")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
}
