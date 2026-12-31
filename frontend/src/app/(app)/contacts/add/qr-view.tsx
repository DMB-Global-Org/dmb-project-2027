"use client";

import { useTranslations } from "next-intl";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { gql } from "@/lib/graphql/client";
import {
  RENEW_CONTACT_FORM_MUTATION,
  REVOKE_CONTACT_FORM_MUTATION,
} from "@/lib/graphql/operations";
import type { MyContactForm } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

export function QrView({ form }: { form: MyContactForm }) {
  const t = useTranslations("contacts");
  const errorText = useApiErrorText();
  const router = useRouter();
  // Replacing or revoking kills printed codes, so both ask first.
  const [asking, setAsking] = useState<"renew" | "revoke" | null>(null);
  const [busy, setBusy] = useState(false);
  const { url, qrCode } = form;

  async function run(mutation: string) {
    setBusy(true);
    try {
      await gql(mutation);
      router.refresh();
      setAsking(null);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  }

  if (!url || !qrCode) {
    return (
      <>
        <p className="text-sm text-muted-foreground">{t("qrNone")}</p>
        <div>
          <Button disabled={busy} onClick={() => run(RENEW_CONTACT_FORM_MUTATION)}>
            {t("qrCreate")}
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <p className="text-sm text-muted-foreground">{t("qrHint")}</p>
      {/* White around the code whatever the theme, so phones can read it. */}
      <Image
        src={qrCode}
        alt={t("myQr")}
        width={1024}
        height={1024}
        unoptimized
        className="h-auto w-full max-w-xs self-center rounded-lg bg-white p-2"
      />
      <p className="text-center text-xs break-all text-muted-foreground">{url}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <a href={qrCode} download="dmb-qr.png" className={buttonVariants()}>
          {t("qrDownload")}
        </a>
        <Button variant="outline" onClick={() => copy(url)}>
          {t("copyLink")}
        </Button>
        <Button variant="outline" onClick={() => setAsking("renew")}>
          {t("qrRenew")}
        </Button>
        <Button variant="outline" onClick={() => setAsking("revoke")}>
          {t("qrRevoke")}
        </Button>
      </div>
      <Dialog open={asking !== null} onOpenChange={(open) => !open && setAsking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(asking === "renew" ? "qrRenew" : "qrRevoke")}</DialogTitle>
            <DialogDescription>{t("qrWarning")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAsking(null)}>
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() =>
                run(
                  asking === "renew" ? RENEW_CONTACT_FORM_MUTATION : REVOKE_CONTACT_FORM_MUTATION,
                )
              }
            >
              {t(asking === "renew" ? "qrRenew" : "qrRevoke")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
