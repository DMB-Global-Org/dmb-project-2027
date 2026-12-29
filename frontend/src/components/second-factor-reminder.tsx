"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { REMINDER_KEY } from "@/lib/second-factor-reminder";

/** After a login with the password only: recommends turning 2FA on. */
export function SecondFactorReminder() {
  const t = useTranslations("reminder");
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!sessionStorage.getItem(REMINDER_KEY)) return;
    // Opened after hydration: the server cannot know about this flag.
    const timer = setTimeout(() => {
      sessionStorage.removeItem(REMINDER_KEY);
      setOpen(true);
    });
    return () => clearTimeout(timer);
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {/* The footer has the close button, with its own translated label. */}
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {t("text")} {t("future")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t("close")}
          </Button>
          <Button
            onClick={() => {
              setOpen(false);
              router.push("/profile/security");
            }}
          >
            {t("enable")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
