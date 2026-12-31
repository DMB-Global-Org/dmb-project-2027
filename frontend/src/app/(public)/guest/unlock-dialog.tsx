"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { setLocale } from "@/i18n/actions";
import { gql } from "@/lib/graphql/client";
import { ApiError } from "@/lib/graphql/errors";
import {
  END_GUEST_SESSION_MUTATION,
  START_GUEST_PASSKEY_UNLOCK_MUTATION,
  UNLOCK_GUEST_MODE_MUTATION,
} from "@/lib/graphql/operations";
import type { PasskeyRequest } from "@/lib/graphql/types";
import { GUEST_LOCALE_KEY } from "@/lib/guest-locale";
import { signWithPasskey } from "@/lib/passkeys";
import { useApiErrorText } from "@/lib/use-api-error";

export function UnlockDialog({ passkey }: { passkey: boolean }) {
  const t = useTranslations("guest");
  const errorText = useApiErrorText();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  /** Runs one way out; a full load afterwards leaves nothing of the form behind. */
  async function leave(to: string, action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      const locale = sessionStorage.getItem(GUEST_LOCALE_KEY);
      if (locale) await setLocale(locale);
      sessionStorage.removeItem(GUEST_LOCALE_KEY);
      window.location.replace(to);
    } catch (e) {
      const wrong = e instanceof ApiError && e.code === "INVALID_CREDENTIALS";
      setError(wrong ? t("wrongPassword") : errorText(e));
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    void leave("/contacts", () => gql(UNLOCK_GUEST_MODE_MUTATION, { password }));
  }

  const withPasskey = () =>
    leave("/contacts", async () => {
      const { startGuestPasskeyUnlock } = await gql<{
        startGuestPasskeyUnlock: PasskeyRequest;
      }>(START_GUEST_PASSKEY_UNLOCK_MUTATION);
      await gql(UNLOCK_GUEST_MODE_MUTATION, {
        passkey: await signWithPasskey(startGuestPasskeyUnlock),
      });
    });

  return (
    <>
      <Button variant="ghost" size="sm" className="self-center" onClick={() => setOpen(true)}>
        {t("back")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("unlockTitle")}</DialogTitle>
            <DialogDescription>{t("unlockHint")}</DialogDescription>
          </DialogHeader>
          {passkey && (
            <Button disabled={busy} onClick={withPasskey}>
              {t("passkey")}
            </Button>
          )}
          <form onSubmit={submit} className="flex flex-col gap-3">
            <label htmlFor="unlock-password" className="text-sm font-medium">
              {t("password")}
            </label>
            <Input
              id="unlock-password"
              name="password"
              type="password"
              autoComplete="current-password"
            />
            <Button type="submit" variant={passkey ? "outline" : "default"} disabled={busy}>
              {t("unlock")}
            </Button>
          </form>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button
            variant="link"
            size="sm"
            disabled={busy}
            onClick={() => leave("/login", () => gql(END_GUEST_SESSION_MUTATION))}
          >
            {t("signOut")}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
