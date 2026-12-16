"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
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
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import { CHANGE_ACCOUNT_EMAIL_MUTATION } from "@/lib/graphql/operations";
import { displayName, type Account } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

/**
 * Correcting the e-mail of an account that has no password yet (decision 108).
 * Show it only when the backend lists CHANGE_ACCOUNT_EMAIL in `allowedActions`.
 */
export function ChangeEmailButton({ account }: { account: Account }) {
  const t = useTranslations("changeEmail");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await gql(CHANGE_ACCOUNT_EMAIL_MUTATION, { id: account.id, email });
      toast.success(t("saved"));
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const value = email.trim().toLowerCase();
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setEmail(account.email);
          setError("");
          setOpen(true);
        }}
      >
        {t("action")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={save} className="contents" noValidate>
            <DialogHeader>
              <DialogTitle>{t("title", { name: displayName(account) })}</DialogTitle>
              <DialogDescription>{t("text")}</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-label={t("label")}
                aria-invalid={error ? true : undefined}
                autoComplete="off"
                autoFocus
              />
              {error && (
                <p role="alert" className="text-xs text-destructive">
                  {error}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {t("cancel")}
              </Button>
              <Button type="submit" disabled={busy || value === "" || value === account.email}>
                {t("save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
