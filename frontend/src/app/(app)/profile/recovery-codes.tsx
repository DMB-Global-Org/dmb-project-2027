"use client";

import { CopyIcon, DownloadIcon } from "lucide-react";
import { useTranslations } from "next-intl";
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * New recovery codes, shown once. "Next" stays off until they were copied or
 * downloaded, and asks once more before hiding them (decision 133).
 */
export function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const t = useTranslations("security");
  const [saved, setSaved] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      setSaved(true);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([codes.join("\n") + "\n"], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = t("codesFileName");
    link.click();
    URL.revokeObjectURL(url);
    setSaved(true);
  }

  const actions = [
    { label: t("copyHint"), Icon: CopyIcon, onClick: copy },
    { label: t("downloadHint"), Icon: DownloadIcon, onClick: download },
  ];

  return (
    <>
      <p className="font-medium">{t("codesTitle")}</p>
      <p className="text-sm text-muted-foreground">{t("codesText")}</p>
      <div className="rounded-lg border bg-muted/50 p-3">
        <div className="flex justify-end gap-1">
          {actions.map(({ label, Icon, onClick }) => (
            <Tooltip key={label}>
              <TooltipTrigger
                render={<Button variant="ghost" size="icon-sm" onClick={onClick} aria-label={label} />}
              >
                <Icon />
              </TooltipTrigger>
              <TooltipContent>{label}</TooltipContent>
            </Tooltip>
          ))}
        </div>
        <ul className="grid grid-cols-2 gap-1 font-mono text-sm">
          {codes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
      </div>
      {/* A disabled button gets no pointer events, so the wrapper carries the tooltip. */}
      <div className="flex">
        <Tooltip disabled={saved}>
          <TooltipTrigger render={<span className="flex w-full" tabIndex={saved ? undefined : 0} />}>
            <Button className="w-full" disabled={!saved} onClick={() => setConfirming(true)}>
              {t("continue")}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t("codesNotSavedHint")}</TooltipContent>
        </Tooltip>
      </div>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t("codesTitle")}</DialogTitle>
            <DialogDescription>{t("codesHideWarning")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              {t("codesBack")}
            </Button>
            <Button onClick={onDone}>{t("codesProceed")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
