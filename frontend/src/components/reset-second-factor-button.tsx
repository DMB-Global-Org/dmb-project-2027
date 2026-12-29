"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { gql } from "@/lib/graphql/client";
import { RESET_SECOND_FACTOR_MUTATION } from "@/lib/graphql/operations";
import { displayName, type Account } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

/**
 * Turning somebody's 2FA off (decision 124). Show it only when the backend
 * lists RESET_SECOND_FACTOR in `allowedActions`.
 */
export function ResetSecondFactorButton({ account }: { account: Account }) {
  const t = useTranslations("account");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function reset() {
    setBusy(true);
    setError("");
    try {
      await gql(RESET_SECOND_FACTOR_MUTATION, { id: account.id });
      toast.success(t("saved"));
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {t("resetSecondFactor")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("resetSecondFactorTitle", { name: displayName(account) })}</DialogTitle>
            <DialogDescription>{t("resetSecondFactorText")}</DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("cancel")}
            </Button>
            <Button disabled={busy} onClick={reset}>
              {t("resetSecondFactor")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
